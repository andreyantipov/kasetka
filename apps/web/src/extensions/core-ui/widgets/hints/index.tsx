import { button, glyph, Pill as PillView, tone, widget } from "@kasetka/sdk";
import { css } from "styled-system/css";
import { z } from "zod";
import { press } from "../../../../shared/input/pad";

export const Pill = widget(
  {
    props: z.object({ text: z.string(), button: button.nullable(), tone, size: z.enum(["sm", "md"]).nullable(), maxWidth: z.string().nullable().optional(), note: z.string().nullable().optional() }),
    description: "Rounded label, optionally led by a controller-button badge; tapping it presses that button. Use for titles and hints; text past `maxWidth` (CSS length) ends in an ellipsis. `note` (e.g. bound to /library/current/item/verb) shows before the text in the same type, quieter — what the button will do, like Resume.",
  },
  ({ props }) => (props.text ? <PillView {...props} maxWidth={props.maxWidth ?? undefined} note={props.note ?? undefined} onClick={props.button ? () => press(props.button!) : undefined} /> : null),
);

export const HintBar = widget(
  {
    props: z.object({ hints: z.array(z.object({ button, label: z.string() })), tone }),
    description: "Row of controller hints as pills, e.g. A Play, B Back. Tapping a hint presses its button.",
  },
  ({ props }) => (
    <div style={{ display: "flex", gap: "0.5rem" }}>
      {props.hints.map((hint) => (
        <PillView key={hint.button} text={hint.label} button={hint.button} tone={props.tone} onClick={() => press(hint.button)} />
      ))}
    </div>
  ),
);

const hintList = z.array(z.object({ button, label: z.string() }));

/** Hints along the bottom, the mirror of the platform row at the top: the same light pills, the same height. */
export const FooterBar = widget(
  {
    props: z.object({ left: hintList, right: hintList }),
    description:
      "Controller hints along the bottom edge as small floating pills (left and right groups), matching the platform filter row at the top, e.g. ☰ Menu, Y Options … ⧉ Reload. Tapping a hint presses its button.",
  },
  ({ props }) => (
    <div className={css({ position: "absolute", bottom: "var(--k-edge)", left: "var(--k-edge)", right: "var(--k-edge)", zIndex: 2, display: "flex", alignItems: "center", gap: "1", fontSize: "xs", whiteSpace: "nowrap", pointerEvents: "none" })}>
      {props.left.map((h) => (
        <FooterHint key={h.button} {...h} />
      ))}
      <span style={{ flex: 1 }} />
      {props.right.map((h) => (
        <FooterHint key={h.button} {...h} />
      ))}
    </div>
  ),
);

function FooterHint({ button: b, label }: z.infer<typeof hintList>[number]) {
  return (
    <button
      type="button"
      onClick={() => press(b)}
      className={css({ display: "inline-flex", alignItems: "center", gap: "1.5", height: "var(--k-row)", paddingInline: "2.5", paddingLeft: "1", border: "none", outline: "none", borderRadius: "full", fontFamily: "body", fontSize: "xs", cursor: "pointer", pointerEvents: "auto" })}
      style={{ background: "var(--k-pill)", color: "var(--k-pill-fg)" }}
    >
      <span
        className={css({ display: "inline-grid", placeItems: "center", minWidth: "14px", height: "14px", paddingInline: "1", borderRadius: "full", fontSize: "9px", fontWeight: 700, textTransform: "uppercase", flex: "none" })}
        style={{ background: "var(--k-pill-fg)", color: "var(--k-pill)" }}
      >
        {glyph[b] ?? b}
      </span>
      {label}
    </button>
  );
}
