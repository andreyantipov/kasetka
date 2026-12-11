import type { Emulators, Item } from "@kasetka/schema";
import { Config, defineExtension, Files, Launch } from "@kasetka/sdk";
import { Effect, Option, Schema } from "effect";
import defaultEmulators from "./emulators.json";
import { romIntent, romTitle } from "./intent";

/** A ROM names an emulator that emulators.json does not define. */
export class UnknownEmulator extends Schema.TaggedError<UnknownEmulator>()("UnknownEmulator", { emulator: Schema.String }) {}

interface FolderParams {
  dir: string;
  extensions: string[];
  emulator: string;
  args?: Record<string, string>;
}

/** ROM folders as shelves, started through emulator intent templates (emulators.json). */
export default defineExtension({
  id: "core.roms",
  name: "ROMs and emulators",
  permissions: ["files", "launch", "config"],
  sources: {
    folder: {
      description: "Files in a folder under /sdcard. Params: dir, extensions, emulator (key in emulators.json), args.",
      run: (params) =>
        Effect.gen(function* () {
          const { dir, extensions, emulator, args } = params as unknown as FolderParams;
          const paths = yield* (yield* Files).list(dir, extensions);
          return paths.map((path): Item => ({ kind: "rom", title: romTitle(path), path, emulator, args }));
        }),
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
