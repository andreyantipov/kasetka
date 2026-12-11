import type { ReactNode } from "react";
import { css, cx } from "styled-system/css";
import type { Button } from "../input/pad";

/** Glyphs for button badges; anything else is shown as its name. */
export const glyph: Partial<Record<Button, string>> = { l1: "L", r1: "R", l2: "L2", r2: "R2", start: "☰", select: "⧉" };

const pill = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "1.5",
  borderRadius: "full",
  whiteSpace: "nowrap",
  lineHeight: "1",
  boxShadow: "0 1px 0 rgba(0,0,0,0.12)",
});
const pillTone = {
  light: css({ background: "pill", color: "pillFg" }),
  dark: css({ background: "pillDark", color: "pillDarkFg" }),
};
const pillSize = {
  sm: css({ fontSize: "xs", paddingInline: "2.5", paddingBlock: "1.5" }),
  md: css({ fontSize: "md", paddingInline: "3.5", paddingBlock: "2" }),
};

/** Round controller-button badge, colored against the pill it sits on. */
export function Badge({ button, tone }: { button: Button; tone: "light" | "dark" }) {
  return (
    <span
      className={css({
        display: "inline-grid",
        placeItems: "center",
        minWidth: "1.3em",
        height: "1.3em",
        paddingInline: "0.3em",
        borderRadius: "full",
        fontSize: "0.75em",
        fontWeight: "bold",
        textTransform: "uppercase",
      })}
      style={{
        background: tone === "light" ? "var(--k-pill-fg)" : "var(--k-pill-dark-fg)",
        color: tone === "light" ? "var(--k-pill)" : "var(--k-pill-dark)",
      }}
    >
      {glyph[button] ?? button}
    </span>
  );
}

export function Pill(props: { text: ReactNode; button?: Button | null; tone: "light" | "dark"; size?: "sm" | "md" | null }) {
  return (
    <span className={cx(pill, pillTone[props.tone], pillSize[props.size ?? "sm"])}>
      {props.button && <Badge button={props.button} tone={props.tone} />}
      {props.text}
    </span>
  );
}

/** A faint button hint for bars: tells which shoulder button walks a menu. */
export function Hint({ button }: { button: Button }) {
  return <span className={css({ fontSize: "0.65rem", fontWeight: "bold", opacity: 0.45, paddingInline: "1.5" })}>{glyph[button] ?? button}</span>;
}
