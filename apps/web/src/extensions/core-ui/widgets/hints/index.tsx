import { button, HintFooter, Pill as PillView, tone, widget } from "@kasetka/sdk";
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
  ({ props }) => <HintFooter left={props.left.map((h) => [h.button, h.label] as const)} right={props.right.map((h) => [h.button, h.label] as const)} onPress={press} style={{ zIndex: 2 }} />,
);
