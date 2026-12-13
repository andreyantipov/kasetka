import { useEffect, useRef } from "react";
import { css } from "styled-system/css";
import { z } from "zod";
import { button, gesture, hold, widget } from "@kasetka/sdk";
import { watchGestures } from "../../../../shared/input/gestures";
import { onPress } from "../../../../shared/input/pad";

const justify = { start: "flex-start", center: "center", end: "flex-end", between: "space-between" } as const;
const align = { start: "flex-start", center: "center", end: "flex-end" } as const;
const fontSize = { sm: "sm", md: "md", lg: "xl", xl: "3xl" } as const;
const corner = {
  "top-left": { top: 0, left: 0 },
  "top-right": { top: 0, right: 0 },
  "bottom-left": { bottom: 0, left: 0 },
  "bottom-right": { bottom: 0, right: 0 },
  top: { top: 0, left: "50%", transform: "translateX(-50%)" },
  bottom: { bottom: 0, left: "50%", transform: "translateX(-50%)" },
} as const;

export const Screen = widget(
  {
    props: z.object({
      direction: z.enum(["column", "row"]).nullable(),
      gap: z.string().nullable(),
      padding: z.string().nullable(),
    }),
    slots: ["default"],
    events: [...button.options, ...hold.options, ...gesture.options],
    description:
      "Full-screen root with the theme background (theme.json: bg, dot, dot-gap). Receives every gamepad button, shoulder hold (l1Hold…r2Hold) and touch gesture (swipeLeft/Right/Up/Down, longPress) as an event of the same name; bind them with `on` to actions.",
  },
  ({ props, children, emit }) => {
    const root = useRef<HTMLDivElement>(null);
    // Every gamepad press and gesture becomes an event on the root; the spec decides what each one does.
    useEffect(() => onPress((b) => emit(b), root.current), [emit]);
    useEffect(() => (root.current ? watchGestures(root.current, (g) => emit(g)) : undefined), [emit]);
    return (
      <div
        ref={root}
        className={css({ position: "relative", display: "flex", height: "100vh", width: "100vw", overflow: "hidden", color: "fg", fontFamily: "body" })}
        style={{
          // Gestures are ours: no browser panning or zoom (scrolling areas opt back in with touch-action: pan-y).
          touchAction: "none",
          flexDirection: props.direction ?? "column",
          gap: props.gap ?? undefined,
          padding: props.padding ?? undefined,
          background: "var(--k-bg)",
          backgroundImage: "radial-gradient(var(--k-dot) 1px, transparent 1.2px)",
          backgroundSize: "var(--k-dot-gap) var(--k-dot-gap)",
        }}
      >
        {children}
      </div>
    );
  },
);

export const Row = widget(
  {
    props: z.object({
      justify: z.enum(["start", "center", "end", "between"]).nullable(),
      align: z.enum(["start", "center", "end"]).nullable(),
      gap: z.string().nullable(),
      grow: z.boolean().nullable(),
    }),
    slots: ["default"],
    description: "Horizontal layout container.",
  },
  ({ props, children }) => (
    <div
      className={css({ display: "flex" })}
      style={{
        justifyContent: justify[props.justify ?? "start"],
        alignItems: align[props.align ?? "center"],
        gap: props.gap ?? undefined,
        flexGrow: props.grow ? 1 : undefined,
        minHeight: 0,
      }}
    >
      {children}
    </div>
  ),
);

export const Corner = widget(
  {
    props: z.object({
      position: z.enum(["top-left", "top-right", "bottom-left", "bottom-right", "top", "bottom"]),
      inset: z.string().nullable(),
      gap: z.string().nullable(),
    }),
    slots: ["default"],
    description: "Pins its children to a corner or edge of the Screen, over everything else.",
  },
  ({ props, children }) => (
    <div
      className={css({ position: "absolute", display: "flex", alignItems: "center", zIndex: 1 })}
      style={{ ...corner[props.position], margin: props.inset ?? undefined, gap: props.gap ?? undefined }}
    >
      {children}
    </div>
  ),
);

export const Text = widget(
  {
    props: z.object({
      text: z.string(),
      size: z.enum(["sm", "md", "lg", "xl"]).nullable(),
      tone: z.enum(["fg", "muted", "accent"]).nullable(),
      align: z.enum(["start", "center", "end"]).nullable(),
    }),
    description: "A line of text; bind `text` to state for live values.",
  },
  ({ props }) => (
    <div
      className={css({ fontWeight: "bold", letterSpacing: "0.01em" })}
      style={{
        fontSize: `var(--font-sizes-${fontSize[props.size ?? "md"]})`,
        color: `var(--k-${props.tone ?? "fg"})`,
        textAlign: props.align ?? "start",
        width: "100%",
      }}
    >
      {props.text}
    </div>
  ),
);
