import { readConfig } from "./bridge";
import defaults from "./specs/theme.json";

export type Palette = Record<string, string>;
export type Mode = "system" | "light" | "dark";
export interface ThemeConfig {
  /** "system" follows the OS dark-mode switch; "light"/"dark" pin one palette. */
  mode: Mode;
  light: Palette;
  dark: Palette;
}

/** Device theme.json is merged over the bundled one, palette by palette and key by key. */
export function mergeTheme(base: ThemeConfig, override: Partial<ThemeConfig> | null): ThemeConfig {
  return {
    mode: override?.mode ?? base.mode,
    light: { ...base.light, ...override?.light },
    dark: { ...base.dark, ...override?.dark },
  };
}

/** The palette to show for a config and the OS preference. */
export function pickPalette(theme: ThemeConfig, systemDark: boolean): Palette {
  const dark = theme.mode === "dark" || (theme.mode === "system" && systemDark);
  return dark ? theme.dark : theme.light;
}

const listeners = new Set<() => void>();
const media = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
let current: ThemeConfig = defaults as ThemeConfig;

function paint(): void {
  const palette = pickPalette(current, media?.matches ?? false);
  const root = document.documentElement;
  for (const [name, value] of Object.entries(palette)) root.style.setProperty(`--k-${name}`, value);
  root.dataset.theme = palette === current.dark ? "dark" : "light";
  for (const listener of listeners) listener();
}

/** Applies theme.json as the CSS variables Panda tokens and specs (`var(--k-…)`) use. */
export function applyTheme(): void {
  current = mergeTheme(defaults as ThemeConfig, readConfig<Partial<ThemeConfig>>("theme.json"));
  paint();
}

media?.addEventListener("change", paint);

/** Runs `listener` whenever the palette changes (theme reload or OS dark-mode switch). */
export function onThemeChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Resolves "var(--k-name)" to its current value, so non-CSS consumers (WebGL) can use theme colors. */
export function resolveColor(value: string): string {
  const m = /^var\((--[\w-]+)\)$/.exec(value.trim());
  if (!m) return value;
  return getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() || "#000";
}
