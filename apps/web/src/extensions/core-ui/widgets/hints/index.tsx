import { button, glyph, Pill as PillView, tone, widget } from "@kasetka/sdk";
import { css } from "styled-system/css";
import { z } from "zod";
import { press } from "../../../../shared/input/pad";

export const Pill = widget(
  {
    props: z.object({ text: z.string(), button: button.nullable(), tone, size: z.enum(["sm", "md"]).nullable(), maxWidth: z.string().nullable().optional() }),
    description: "Rounded label, optionally led by a controller-button badge; tapping it presses that button. Use for titles and hints; text past `maxWidth` (CSS length) ends in an ellipsis.",
  },
  ({ props }) => (props.text ? <PillView {...props} maxWidth={props.maxWidth ?? undefined} onClick={props.button ? () => press(props.button!) : undefined} /> : null),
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

/** The bottom strip, the mirror of the top bar: same height, same dark square band. */
export const FooterBar = widget(
  {
    props: z.object({ left: hintList, right: hintList }),
    description:
      "Thin dark square strip along the bottom (as tall as the top bar), with controller hints on the left and right, e.g. ☰ Menu, Y Options … ⧉ Reload. Tapping a hint presses its button.",
  },
  ({ props }) => (
    <div
      className={css({ position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 2, display: "flex", alignItems: "center", height: "24px", paddingInline: "1", fontSize: "xs", whiteSpace: "nowrap" })}
      style={{ background: "color-mix(in srgb, var(--k-bar) 35%, #000)", color: "var(--k-bar-fg)", boxShadow: "0 -1px 0 var(--k-bar-edge)" }}
    >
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
      className={css({ display: "inline-flex", alignItems: "center", gap: "1.5", height: "24px", paddingInline: "2", border: "none", outline: "none", borderRadius: "0", background: "transparent", color: "inherit", fontFamily: "body", fontSize: "xs", cursor: "pointer" })}
    >
      <span
        className={css({ display: "inline-grid", placeItems: "center", minWidth: "15px", height: "15px", paddingInline: "1", borderRadius: "full", fontSize: "9px", fontWeight: 700, textTransform: "uppercase", flex: "none" })}
        style={{ background: "var(--k-bar-fg)", color: "#000", opacity: 0.85 }}
      >
        {glyph[b] ?? b}
      </span>
      <span style={{ opacity: 0.8 }}>{label}</span>
    </button>
  );
}
