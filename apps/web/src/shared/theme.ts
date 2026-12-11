type Palette = Record<string, string>;

const listeners = new Set<() => void>();

/** Writes a palette as `--k-<name>` CSS variables (what Panda tokens and spec `var(--k-…)` colors read). */
export function paintPalette(palette: Palette, dark: boolean): void {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(palette)) root.style.setProperty(`--k-${name}`, value);
  root.dataset.theme = dark ? "dark" : "light";
  // The in-game menu (overlay.html, same origin) paints itself with the launcher's palette.
  try {
    localStorage.setItem("kasetka.palette", JSON.stringify(palette));
  } catch {}
  for (const listener of listeners) listener();
}

/** Runs `listener` after every repaint (theme reload or OS dark-mode switch). */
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
