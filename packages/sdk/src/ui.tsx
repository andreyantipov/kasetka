import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { z } from "zod";
import type { Button, Gesture, Hold } from "./extension";

/**
 * Small UI primitives every layout needs, styled only with theme variables (--k-*), so extensions look native
 * without the shell's CSS toolchain.
 */

/** Controller buttons as spec values. */
export const button = z.enum(["a", "b", "x", "y", "l1", "r1", "l2", "r2", "start", "select", "up", "down", "left", "right"]) satisfies z.ZodType<Button>;
export const hold = z.enum(["l1Hold", "r1Hold"]) satisfies z.ZodType<Hold>;
export const gesture = z.enum(["swipeLeft", "swipeRight", "swipeUp", "swipeDown", "longPress"]) satisfies z.ZodType<Gesture>;
export const tone = z.enum(["light", "dark"]);
export type Tone = z.infer<typeof tone>;

/** Glyphs for button badges; anything else is shown as its name. */
export const glyph: Partial<Record<Button, string>> = { l1: "L", r1: "R", l2: "L2", r2: "R2", start: "☰", select: "⧉" };

export type Direction = "up" | "down" | "left" | "right";
const isDirection = (b: string): b is Direction => b === "up" || b === "down" || b === "left" || b === "right";

/** Window event the shell sends on every button press (detail: the Button), so drawn buttons can react. */
export const PRESS_EVENT = "kasetka:press";

/** Re-renders briefly when one of these buttons is pressed: returns the one pressed, or null. */
function usePressed(buttons: ReadonlyArray<string>, ms = 170): string | null {
  const [pressed, setPressed] = useState<string | null>(null);
  const key = buttons.join(",");
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const on = (e: Event) => {
      const b = (e as CustomEvent<string>).detail;
      if (!key.split(",").includes(b)) return;
      setPressed(b);
      clearTimeout(t);
      t = setTimeout(() => setPressed(null), ms);
    };
    window.addEventListener(PRESS_EVENT, on);
    return () => {
      window.removeEventListener(PRESS_EVENT, on);
      clearTimeout(t);
    };
  }, [key, ms]);
  return pressed;
}

const ARM_SHIFT: Record<Direction, string> = { up: "0 1.4px", down: "0 -1.4px", left: "1.4px 0", right: "-1.4px 0" };
const ARM: Record<Direction, string> = {
  up: "M9.5 1.5h5a1 1 0 0 1 1 1v6.1L12 12 8.5 8.6V2.5a1 1 0 0 1 1-1z",
  down: "M9.5 22.5h5a1 1 0 0 0 1-1v-6.1L12 12l-3.5 3.4v6.1a1 1 0 0 0 1 1z",
  left: "M1.5 9.5v5a1 1 0 0 0 1 1h6.1L12 12 8.6 8.5H2.5a1 1 0 0 0-1 1z",
  right: "M22.5 9.5v5a1 1 0 0 1-1 1h-6.1L12 12l3.4-3.5h6.1a1 1 0 0 1 1 1z",
};

/**
 * A D-pad: a cross whose lit arms (e.g. ["up", "down"] for "▲/▼ changes this") are bright, the others faint;
 * pressing one of them sinks that arm for a moment. Uses the current color.
 */
export function DpadIcon({ lit, size = "1.15em" }: { lit: ReadonlyArray<Direction>; size?: string | number }) {
  const pressed = usePressed(lit);
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} style={{ flex: "none", display: "inline-block", verticalAlign: "middle", overflow: "visible" }} aria-hidden>
      <circle cx="12" cy="12" r="2.2" fill="currentColor" opacity={0.18} />
      {(Object.keys(ARM) as Direction[]).map((d) => {
        const on = lit.includes(d);
        const down = pressed === d;
        return (
          <g key={d} style={{ translate: down ? ARM_SHIFT[d] : "0 0", transition: "translate 90ms ease-out, opacity 90ms" }}>
            <path d={ARM[d]} fill="currentColor" opacity={on ? (down ? 1 : 0.85) : 0.18} />
          </g>
        );
      })}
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
export function Pill(props: { text: ReactNode; button?: Button | null; tone: Tone; size?: "sm" | "md" | null; maxWidth?: string; note?: string | null; onClick?: () => void }) {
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
      {props.note && (
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3em", fontSize: "0.7em", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", opacity: 0.75 }}>
          <span style={{ width: "0.55em", height: "0.55em", borderRadius: 999, background: "#3fb950", boxShadow: "0 0 0 2px rgba(63,185,80,0.25)" }} />
          {props.note}
        </span>
      )}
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
