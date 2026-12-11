import type { Emulators, Item, RomSource } from "@kasetka/schema";
import { Config, defineExtension, Files, Launch, type Platform } from "@kasetka/sdk";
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
  permissions: ["files", "launch", "config"],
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
  launchers: {
    rom: {
      description: "Starts a ROM in its emulator; emulators.json on the device is merged over the bundled templates.",
      launch: (item) =>
        Effect.gen(function* () {
          if (item.kind !== "rom") return;
          const custom = yield* (yield* Config).read<Emulators>("emulators.json");
          const emulators = { ...(defaultEmulators as Emulators), ...Option.getOrElse(custom, () => ({})) };
          const intent = romIntent(emulators, item);
          if (!intent) return yield* new UnknownEmulator({ emulator: item.emulator });
          yield* (yield* Launch).intent(intent);
        }),
    },
  },
});
