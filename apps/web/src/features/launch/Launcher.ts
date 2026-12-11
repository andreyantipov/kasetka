import type { Emulators, Item } from "@kasetka/schema";
import { Context, Effect, Layer, Schema } from "effect";
import { LaunchRefused, NativeBridge } from "../../shared/native/NativeBridge";
import { romIntent } from "./model";

/** A ROM's shelf names an emulator that emulators.json does not define. */
export class UnknownEmulator extends Schema.TaggedError<UnknownEmulator>()("UnknownEmulator", {
  emulator: Schema.String,
}) {}

/** Starts whatever an item is: an installed app, or a ROM in its emulator. */
export class Launcher extends Context.Service<Launcher, {
  launch(item: Item, emulators: Emulators): Effect.Effect<void, LaunchRefused | UnknownEmulator>;
}>()("kasetka/features/launch/Launcher") {
  static readonly layer = Layer.effect(
    Launcher,
    Effect.gen(function* () {
      const native = yield* NativeBridge;
      const launch = Effect.fn("Launcher.launch")(function* (item: Item, emulators: Emulators) {
        if (item.kind === "app") return yield* native.launchApp(item.package);
        const intent = romIntent(emulators, item);
        if (!intent) return yield* new UnknownEmulator({ emulator: item.emulator });
        return yield* native.launchIntent(intent);
      });
      return Launcher.of({ launch });
    }),
  );
}
