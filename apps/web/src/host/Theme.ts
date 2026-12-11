import { Context, Effect, Layer, Option, Ref } from "effect";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { paintPalette } from "../shared/theme";
import { Host } from "./Host";
import { isDark, mergeTheme, pickPalette, type ThemeConfig, type ThemeFile } from "./theme-model";

const DEFAULT_THEME = "kasetka";

/** Paints the theme extensions contribute, as chosen by theme.json, following the OS dark-mode switch. */
export class Theme extends Context.Service<Theme, {
  /** Re-reads theme.json and the installed themes, and repaints. */
  readonly reload: Effect.Effect<void>;
}>()("kasetka/host/Theme") {
  static readonly layer = Layer.effect(
    Theme,
    Effect.gen(function* () {
      const config = yield* DeviceConfig;
      const host = yield* Host;
      const media = matchMedia("(prefers-color-scheme: dark)");
      const current = yield* Ref.make<ThemeConfig | null>(null);

      const paint = Effect.gen(function* () {
        const theme = yield* Ref.get(current);
        if (theme) paintPalette(pickPalette(theme, media.matches), isDark(theme, media.matches));
      });

      const reload = Effect.gen(function* () {
        const file = Option.getOrNull(yield* config.read<ThemeFile>("theme.json"));
        const themes = (yield* host.installed).flatMap((e) => Object.entries(e.extension.themes ?? {}));
        const wanted = file?.use ?? DEFAULT_THEME;
        const chosen = themes.find(([name]) => name === wanted) ?? themes.find(([name]) => name === DEFAULT_THEME) ?? themes[0];
        if (!chosen) return yield* Effect.logWarning("no themes installed");
        if (chosen[0] !== wanted) yield* Effect.logWarning(`theme "${wanted}" is not installed, using "${chosen[0]}"`);
        yield* Ref.set(current, mergeTheme({ mode: "system", ...chosen[1] }, file));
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

      return Theme.of({ reload });
    }),
  );
}
