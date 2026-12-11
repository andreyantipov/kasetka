import { button, Pill as PillView, tone, widget } from "@kasetka/sdk";
import { z } from "zod";

export const Pill = widget(
  {
    props: z.object({ text: z.string(), button: button.nullable(), tone, size: z.enum(["sm", "md"]).nullable(), maxWidth: z.string().nullable().optional() }),
    description: "Rounded label, optionally led by a controller-button badge. Use for titles and hints; text past `maxWidth` (CSS length) ends in an ellipsis.",
  },
  ({ props }) => (props.text ? <PillView {...props} maxWidth={props.maxWidth ?? undefined} /> : null),
);

export const HintBar = widget(
  {
    props: z.object({ hints: z.array(z.object({ button, label: z.string() })), tone }),
    description: "Row of controller hints as pills, e.g. A Play, B Back.",
  },
  ({ props }) => (
    <div style={{ display: "flex", gap: "0.5rem" }}>
      {props.hints.map((hint) => (
        <PillView key={hint.button} text={hint.label} button={hint.button} tone={props.tone} />
      ))}
    </div>
  ),
);
