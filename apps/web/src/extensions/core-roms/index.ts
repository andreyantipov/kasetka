import type { Emulators, Item, RomSource } from "@kasetka/schema";
import { action, Config, defineExtension, Files, Launch, Library, Net, type Platform, Shell } from "@kasetka/sdk";
import { z } from "zod";
import { Effect, Option, Schema } from "effect";
import defaultEmulators from "./emulators.json";
import { romIntent, romTitle } from "./intent";
import bundledSystems from "./systems.json";

/** A ROM names an emulator that emulators.json does not define. */
export class UnknownEmulator extends Schema.TaggedError<UnknownEmulator>()("UnknownEmulator", { emulator: Schema.String }) {}

/** A console: how its games look (Platform) and where they live (RomSource). */
type System = Platform & { roms: Omit<RomSource, "platform"> };
const bundled = bundledSystems as unknown as Record<string, System>;

/** systems.json on the device is merged over the bundled systems by key (e.g. to move a folder or add a console). */
const systems = Effect.gen(function* () {
  const custom = Option.getOrElse(yield* (yield* Config).read<Record<string, Partial<System>>>("systems.json"), () => ({}));
  const out: Record<string, System> = { ...bundled };
  for (const [id, s] of Object.entries(custom)) out[id] = { ...bundled[id], ...s } as System;
  return out;
});

/** Bundled emulator templates with emulators.json on the device merged over them. */
const allEmulators = Effect.gen(function* () {
  const custom = yield* (yield* Config).read<Emulators>("emulators.json");
  return { ...(defaultEmulators as Emulators), ...Option.getOrElse(custom, () => ({})) };
});

const folder = (source: RomSource) =>
  Effect.gen(function* () {
    const paths = yield* (yield* Files).list(source.dir, source.extensions);
    return paths.map(
      (path): Item => ({ kind: "rom", title: romTitle(path), path, emulator: source.emulator, args: source.args, platform: source.platform }),
    );
  });

/** Consoles as platforms (with their cartridge or disc shapes), their ROM folders as sources, and starting ROMs in emulators. */
export default defineExtension({
  id: "core.roms",
  name: "ROMs and emulators",
  permissions: ["files", "launch", "config", "net", "library", "shell"],
  platforms: Object.fromEntries(Object.entries(bundled).map(([id, { roms: _, ...platform }]) => [id, platform])),
  sources: {
    all: {
      description: "Every console's ROMs (systems.json), console by console.",
      run: () =>
        Effect.gen(function* () {
          const all = yield* systems;
          const lists = yield* Effect.forEach(Object.entries(all), ([id, s]) => folder({ ...s.roms, platform: id }));
          return lists.flat();
        }),
    },
    system: {
      description: "One console's ROMs. Params: id (a key in systems.json, e.g. \"gba\").",
      run: (params) =>
        Effect.gen(function* () {
          const id = String(params.id);
          const s = (yield* systems)[id];
          return s ? yield* folder({ ...s.roms, platform: id }) : [];
        }),
    },
    folder: {
      description: "Files in a folder under /sdcard. Params: dir, extensions, emulator (key in emulators.json), args, platform.",
      run: (params) => folder(params as unknown as RomSource),
    },
  },
  itemMenu: {
    entries: (item) =>
      Effect.gen(function* () {
        if (item.kind !== "rom") return [];
        const emulators = yield* allEmulators;
        const emulator = emulators[item.emulator];
        if (!emulator) return [];
        const core = item.args?.core ? ` (${item.args.core})` : "";
        return [{ title: `Open ${emulator.title}${core}`, action: "core.roms/openEmulator", params: { emulator: item.emulator } }];
      }),
  },
  actions: {
    install: action({
      params: z.object({ platform: z.string(), url: z.string().url(), fileName: z.string(), title: z.string().optional() }),
      description:
        "Download a game into its console's ROM folder (systems.json), then reload, so it shows up with the other games. Params: platform (a key in systems.json), url (HTTPS), fileName, title.",
      run: ({ platform, url, fileName, title }) =>
        Effect.gen(function* () {
          const shell = yield* Shell;
          const all = yield* systems;
          const name = fileName.replace(/[^\w .()+-]/g, "_").replace(/^\.+/, "");
          // Into the console's folder if it takes this kind of file, else a console that does (a .gb game sold as GBC).
          const ext = name.split(".").pop()?.toLowerCase() ?? "";
          const takes = (x: System | undefined) => !!x?.roms.extensions.map((e) => e.toLowerCase()).includes(ext);
          const s = takes(all[platform]) ? all[platform] : (Object.values(all).find(takes) ?? all[platform]);
          if (!s || !name) return yield* shell.notify({ tone: "warn", icon: "!", title: "Can't install", text: `No ROM folder for ${platform}` });
          const saved = yield* (yield* Net).download(url, `/${s.roms.dir.replace(/^\/+|\/+$/g, "")}/${name}`).pipe(Effect.option);
          if (Option.isNone(saved)) return yield* shell.notify({ tone: "warn", icon: "!", title: "Download failed", text: title ?? name });
          yield* (yield* Library).reload;
          yield* shell.notify({ tone: "info", icon: "✓", title: title ?? romTitle(name), text: "Added to Games" });
        }),
    }),
    remove: action({
      params: z.object({ path: z.string(), title: z.string().optional() }),
      description: "Delete a game's file (a path relative to /sdcard, as a ROM item has it), then reload. Saves are kept.",
      run: ({ path, title }) =>
        Effect.gen(function* () {
          const shell = yield* Shell;
          const name = title ?? romTitle(path.split("/").pop() ?? path);
          if (!(yield* (yield* Files).remove(path))) return yield* shell.notify({ tone: "warn", icon: "!", title: "Can't delete", text: name });
          yield* (yield* Library).reload;
          yield* shell.notify({ tone: "info", icon: "✓", title: name, text: "Deleted" });
        }),
    }),
    openEmulator: action({
      params: z.object({ emulator: z.string() }),
      description: "Open an emulator app by its key in emulators.json (for its settings, controls, cores).",
      run: ({ emulator }) =>
        Effect.gen(function* () {
          const e = (yield* allEmulators)[emulator];
          if (!e) return yield* new UnknownEmulator({ emulator });
          yield* (yield* Launch).app(e.intent.package);
        }),
    }),
  },
  launchers: {
    rom: {
      description: "Starts a ROM in its emulator; emulators.json on the device is merged over the bundled templates.",
      launch: (item) =>
        Effect.gen(function* () {
          if (item.kind !== "rom") return;
          const intent = romIntent(yield* allEmulators, item);
          if (!intent) return yield* new UnknownEmulator({ emulator: item.emulator });
          yield* (yield* Launch).intent(intent);
        }),
    },
  },
});
