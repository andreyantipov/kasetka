export type Palette = Record<string, string>;
export type Mode = "system" | "light" | "dark";
/** /sdcard/kasetka/theme.json: which contributed theme to use, light/dark mode, and token overrides. */
export interface ThemeFile {
  use?: string;
  mode?: Mode;
  light?: Palette;
  dark?: Palette;
}

export interface ThemeConfig {
  /** "system" follows the OS dark-mode switch; "light"/"dark" pin one palette. */
  mode: Mode;
  light: Palette;
  dark: Palette;
}

/** Device theme.json is merged over the bundled one, palette by palette and key by key. */
export function mergeTheme(base: ThemeConfig, override: ThemeFile | null): ThemeConfig {
  return {
    mode: override?.mode ?? base.mode,
    light: { ...base.light, ...override?.light },
    dark: { ...base.dark, ...override?.dark },
  };
}

/** Which palette to show for a config and the OS preference. */
export function isDark(theme: ThemeConfig, systemDark: boolean): boolean {
  return theme.mode === "dark" || (theme.mode === "system" && systemDark);
}

export function pickPalette(theme: ThemeConfig, systemDark: boolean): Palette {
  return isDark(theme, systemDark) ? theme.dark : theme.light;
}
