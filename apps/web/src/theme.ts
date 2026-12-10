import { readConfig } from "./bridge";
import defaults from "./specs/theme.json";

export type Theme = typeof defaults;

/** Applies theme.json (device override merged over the bundled default) as the CSS variables Panda tokens use. */
export function applyTheme(): void {
  const theme: Theme = { ...defaults, ...(readConfig<Partial<Theme>>("theme.json") ?? {}) };
  for (const [name, value] of Object.entries(theme)) {
    document.documentElement.style.setProperty(`--k-${name}`, value);
  }
}
