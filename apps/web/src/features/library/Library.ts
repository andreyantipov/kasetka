import type { Emulators, Library as LibraryRules } from "@kasetka/schema";
import { Context, Effect, Layer, Option } from "effect";
import { DeviceConfig } from "../../shared/config/DeviceConfig";
import { NativeBridge } from "../../shared/native/NativeBridge";
import defaultEmulators from "./emulators.json";
import defaultLibrary from "./library.json";
import { buildShelves, romSources, type Shelf } from "./model";

export interface LibrarySnapshot {
  shelves: Shelf[];
  emulators: Emulators;
}

/** What the launcher shows: shelf rules (library.json) applied to the device's apps and ROM folders. */
export class Library extends Context.Service<Library, {
  readonly load: Effect.Effect<LibrarySnapshot>;
}>()("kasetka/features/library/Library") {
  static readonly layer = Layer.effect(
    Library,
    Effect.gen(function* () {
      const native = yield* NativeBridge;
      const config = yield* DeviceConfig;

      const load = Effect.gen(function* () {
        // library.json on the device replaces the bundled rules; emulators.json is merged over the defaults by key.
        const rules = Option.getOrElse(yield* config.read<LibraryRules>("library.json"), () => defaultLibrary as LibraryRules);
        const extraEmulators = Option.getOrElse(yield* config.read<Emulators>("emulators.json"), () => ({}));
        const apps = yield* native.listApps;
        const scanned = yield* Effect.forEach(romSources(rules), (s) =>
          native.listFiles(s.dir, s.extensions).pipe(Effect.map((paths) => [s.shelf, paths] as const)),
        );
        return {
          shelves: buildShelves(rules, apps, Object.fromEntries(scanned)),
          emulators: { ...(defaultEmulators as Emulators), ...extraEmulators },
        };
      }).pipe(Effect.withSpan("Library.load"));

      return Library.of({ load });
    }),
  );
}
