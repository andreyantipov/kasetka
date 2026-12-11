import { css } from "styled-system/css";
import { z } from "zod";
import { Pill as PillView } from "../../../../shared/ui/Pill";
import { button, tone, widget } from "../../../../shared/ui/widget";

export const Pill = widget(
  {
    props: z.object({ text: z.string(), button: button.nullable(), tone, size: z.enum(["sm", "md"]).nullable() }),
    description: "Rounded label, optionally led by a controller-button badge. Use for titles and hints.",
  },
  ({ props }) => (props.text ? <PillView {...props} /> : null),
);

export const HintBar = widget(
  {
    props: z.object({ hints: z.array(z.object({ button, label: z.string() })), tone }),
    description: "Row of controller hints as pills, e.g. A Play, B Back.",
  },
  ({ props }) => (
    <div className={css({ display: "flex", gap: "2" })}>
      {props.hints.map((hint) => (
        <PillView key={hint.button} text={hint.label} button={hint.button} tone={props.tone} />
      ))}
    </div>
  ),
);
