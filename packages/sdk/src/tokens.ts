/**
 * Design tokens: the one source of sizes, type and motion for every surface kasetka draws — the launcher, the
 * in-game menu (overlay.html) and the native cards over games (toasts, volume), which receive them through the
 * bridge. Colors are the theme's palette (`--k-<name>`); everything here is the shape around them.
 *
 * Pixel values are CSS px of the device viewport (Android dp on the native side).
 */
export const tokens = {
  /** The layout grid every screen sits on: top bar, edge gap, a row (filters, footer hints). */
  layout: { barH: 24, edge: 12, row: 20 },
  /** Gaps, on a 2px grid. */
  space: { xs: 4, sm: 6, md: 8, lg: 12 },
  radius: { sm: 6, md: 9, lg: 12, full: 999 },
  /** Type sizes: captions and section labels, body text, titles, the focused item's name. */
  text: { caption: 10, body: 12, title: 14, display: 16 },
  /** Durations (ms) and curves: quick feedback, things appearing, panels sliding. */
  motion: { fast: 100, base: 160, slow: 240, out: "cubic-bezier(.16,1,.3,1)", in: "cubic-bezier(.4,0,1,1)" },
} as const;

/**
 * Colors every palette has; a theme that leaves one out gets these. `good`/`warn`/`critical` are notice and gauge
 * tones (info is the accent); `on-accent` is text on the accent (the focused row or tile).
 */
export const paletteDefaults: Readonly<Record<string, string>> = {
  good: "#3fb950",
  warn: "#f0a020",
  critical: "#e5484d",
  "on-accent": "#ffffff",
};

export type NoticeToneName = "info" | "good" | "warn" | "critical";
/** A notice tone's color (info is the accent). */
export const toneColor = (t: NoticeToneName): string => (t === "info" ? "var(--k-accent)" : `var(--k-${t})`);

/** Tokens as CSS variables: --k-bar-h, --k-edge, --k-row, --k-space-md, --k-radius-lg, --k-text-body, --k-motion-base… */
export function tokenVars(): Record<string, string> {
  const out: Record<string, string> = {
    "--k-bar-h": `${tokens.layout.barH}px`,
    "--k-edge": `${tokens.layout.edge}px`,
    "--k-row": `${tokens.layout.row}px`,
  };
  for (const [group, values] of Object.entries({ space: tokens.space, radius: tokens.radius, text: tokens.text })) {
    for (const [k, v] of Object.entries(values)) out[`--k-${group}-${k}`] = `${v}px`;
  }
  for (const [k, v] of Object.entries(tokens.motion)) out[`--k-motion-${k}`] = typeof v === "number" ? `${v}ms` : v;
  return out;
}

/** Writes the tokens onto the document root (each page does this once, before painting its palette). */
export function applyTokens(root: HTMLElement = document.documentElement): void {
  for (const [k, v] of Object.entries(tokenVars())) root.style.setProperty(k, v);
}
