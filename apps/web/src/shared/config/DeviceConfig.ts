import { Context, Effect, Layer, Option } from "effect";
import { NativeBridge } from "../native/NativeBridge";

/** JSON files under /sdcard/kasetka/: user and agent overrides of the bundled defaults. */
export class DeviceConfig extends Context.Service<DeviceConfig, {
  /** Parsed file, or none when it is missing or not valid JSON (then defaults apply). */
  read<T>(name: string): Effect.Effect<Option.Option<T>>;
}>()("kasetka/shared/config/DeviceConfig") {
  static readonly layer = Layer.effect(
    DeviceConfig,
    Effect.gen(function* () {
      const native = yield* NativeBridge;
      const read = <T>(name: string) =>
        native.readConfig(name).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeed(Option.none<T>()),
              onSome: (text) =>
                Effect.try(() => Option.some(JSON.parse(text) as T)).pipe(
                  Effect.catch((e) =>
                    Effect.logWarning(`${name} is not valid JSON, using defaults`, e).pipe(Effect.as(Option.none<T>())),
                  ),
                ),
            }),
          ),
        );
      return DeviceConfig.of({ read });
    }),
  );
}
