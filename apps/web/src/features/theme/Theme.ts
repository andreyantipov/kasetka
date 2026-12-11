import { Context, Effect, Layer, Option, Ref } from "effect";
import { DeviceConfig } from "../../shared/config/DeviceConfig";
import { paintPalette } from "./dom";
import { isDark, mergeTheme, pickPalette, type ThemeConfig } from "./model";
import defaults from "./theme.json";

/** Colors and font from theme.json, following the OS dark-mode switch while the app runs. */
export class Theme extends Context.Service<Theme, {
  /** Re-reads theme.json from the device and repaints. */
  readonly reload: Effect.Effect<void>;
}>()("kasetka/features/theme/Theme") {
  static readonly layer = Layer.effect(
    Theme,
    Effect.gen(function* () {
      const config = yield* DeviceConfig;
      const media = matchMedia("(prefers-color-scheme: dark)");
      const current = yield* Ref.make(defaults as ThemeConfig);

      const paint = Effect.gen(function* () {
        const theme = yield* Ref.get(current);
        paintPalette(pickPalette(theme, media.matches), isDark(theme, media.matches));
      });

      const reload = Effect.gen(function* () {
        const override = yield* config.read<Partial<ThemeConfig>>("theme.json");
        yield* Ref.set(current, mergeTheme(defaults as ThemeConfig, Option.getOrNull(override)));
        yield* paint;
      });

      // Repaint on the OS switch for as long as the app runtime lives.
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const onChange = () => Effect.runSync(paint);
          media.addEventListener("change", onChange);
          return onChange;
        }),
        (onChange) => Effect.sync(() => media.removeEventListener("change", onChange)),
      );

      yield* reload;
      return Theme.of({ reload });
    }),
  );
}
