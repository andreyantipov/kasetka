import type { CSSProperties, ReactNode } from "react";
import { z } from "zod";
import type { Button, Gesture } from "./extension";

/**
 * Small UI primitives every layout needs, styled only with theme variables (--k-*), so extensions look native
 * without the shell's CSS toolchain.
 */

/** Controller buttons as spec values. */
export const button = z.enum(["a", "b", "x", "y", "l1", "r1", "l2", "r2", "start", "select", "up", "down", "left", "right"]) satisfies z.ZodType<Button>;
export const gesture = z.enum(["swipeLeft", "swipeRight", "swipeUp", "swipeDown", "longPress"]) satisfies z.ZodType<Gesture>;
export const tone = z.enum(["light", "dark"]);
export type Tone = z.infer<typeof tone>;

/** Glyphs for button badges; anything else is shown as its name. */
export const glyph: Partial<Record<Button, string>> = { l1: "L", r1: "R", l2: "L2", r2: "R2", start: "☰", select: "⧉" };

export type Direction = "up" | "down" | "left" | "right";
const isDirection = (b: string): b is Direction => b === "up" || b === "down" || b === "left" || b === "right";

/** A D-pad drawn as a cross, the given arms lit (e.g. ["up", "down"] for "▲/▼ changes this"). Uses the current color. */
export function DpadIcon({ lit, size = "1.15em" }: { lit: ReadonlyArray<Direction>; size?: string | number }) {
  const arm = { up: "M9 1h6v7l-3 3-3-3z", down: "M9 23h6v-7l-3-3-3 3z", left: "M1 9v6h7l3-3-3-3z", right: "M23 9v6h-7l-3-3 3-3z" } as const;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} style={{ flex: "none", display: "inline-block", verticalAlign: "middle" }} aria-hidden>
      {(Object.keys(arm) as Direction[]).map((d) => (
        <path key={d} d={arm[d]} fill="currentColor" opacity={lit.includes(d) ? 1 : 0.28} />
      ))}
    </svg>
  );
}

const toneColors = {
  light: { bg: "var(--k-pill)", fg: "var(--k-pill-fg)" },
  dark: { bg: "var(--k-pill-dark)", fg: "var(--k-pill-dark-fg)" },
};

/** Round controller-button badge, colored against the pill it sits on. */
export function Badge({ button, tone }: { button: Button; tone: Tone }) {
  const c = toneColors[tone];
  return (
    <span
      style={{
        display: "inline-grid",
        placeItems: "center",
        minWidth: "1.3em",
        height: "1.3em",
        paddingInline: "0.3em",
        borderRadius: 999,
        fontSize: "0.75em",
        fontWeight: 700,
        textTransform: "uppercase",
        background: c.fg,
        color: c.bg,
        flex: "none",
      }}
    >
      {isDirection(button) ? <DpadIcon lit={[button]} size="1.05em" /> : (glyph[button] ?? button)}
    </span>
  );
}

/** Rounded label, optionally led by a button badge. Long text is cut with an ellipsis at `maxWidth`. */
/** `onClick` makes it a touch target (e.g. a hint that presses its button). */
export function Pill(props: { text: ReactNode; button?: Button | null; tone: Tone; size?: "sm" | "md" | null; maxWidth?: string; onClick?: () => void }) {
  const c = toneColors[props.tone];
  const md = props.size === "md";
  return (
    <span
      onClick={props.onClick}
      style={{
        cursor: props.onClick ? "pointer" : undefined,
        display: "inline-flex",
        alignItems: "center",
        gap: "0.4rem",
        borderRadius: 999,
        whiteSpace: "nowrap",
        lineHeight: 1,
        boxShadow: "0 1px 0 rgba(0,0,0,0.12)",
        background: c.bg,
        color: c.fg,
        fontSize: md ? "1rem" : "0.75rem",
        padding: md ? "0.5rem 0.875rem" : "0.375rem 0.625rem",
        maxWidth: props.maxWidth,
      }}
    >
      {props.button && <Badge button={props.button} tone={props.tone} />}
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{props.text}</span>
    </span>
  );
}

/** A faint button hint for bars: tells which button walks a menu. */
export function Hint({ button, style }: { button: Button | ReadonlyArray<Direction>; style?: CSSProperties }) {
  const lit = typeof button === "string" ? (isDirection(button) ? [button] : null) : button;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", fontSize: "0.65rem", fontWeight: 700, opacity: 0.55, paddingInline: "0.375rem", ...style }}>
      {lit ? <DpadIcon lit={lit} size="1.5em" /> : glyph[button as Button] ?? (button as string)}
    </span>
  );
}

/** The kasetka mark: a cassette. Drawn in the current text color. */
export function Logo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size * 1.5} height={size} viewBox="0 0 24 16" fill="none" stroke="currentColor" aria-label="kasetka" role="img">
      <rect x="1" y="1" width="22" height="14" rx="2.6" strokeWidth="1.7" />
      <circle cx="7.6" cy="6.6" r="2.3" fill="currentColor" stroke="none" />
      <circle cx="16.4" cy="6.6" r="2.3" fill="currentColor" stroke="none" />
      <path d="M7.6 8.9h8.8" strokeWidth="1.1" />
      <path d="M5.6 15l1.6-3.2h9.6l1.6 3.2" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}
