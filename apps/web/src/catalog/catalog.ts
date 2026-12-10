import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { z } from "zod";

/**
 * The kasetka catalog: the only place UI building blocks are defined in code.
 * Screens are JSON specs composed from these (src/specs, overridable from /sdcard/kasetka/ui),
 * so layout, wording, controls and look change without a rebuild — by a person or an agent.
 */

const button = z.enum([
  "a", "b", "x", "y", "l1", "r1", "l2", "r2", "start", "select", "up", "down", "left", "right",
]);

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

export const catalog = defineCatalog(schema, {
  components: {
    Screen: {
      props: z.object({
        direction: z.enum(["column", "row"]).nullable(),
        gap: z.string().nullable(),
        padding: z.string().nullable(),
      }),
      slots: ["default"],
      events: button.options,
      description:
        "Full-screen root. Receives every gamepad button as an event of the same name; bind them with `on` to actions.",
    },
    Row: {
      props: z.object({
        justify: z.enum(["start", "center", "end", "between"]).nullable(),
        align: z.enum(["start", "center", "end"]).nullable(),
        gap: z.string().nullable(),
        grow: z.boolean().nullable(),
      }),
      slots: ["default"],
      description: "Horizontal layout container.",
    },
    Text: {
      props: z.object({
        text: z.string(),
        size: z.enum(["sm", "md", "lg", "xl"]).nullable(),
        tone: z.enum(["fg", "muted", "accent"]).nullable(),
        align: z.enum(["start", "center", "end"]).nullable(),
      }),
      description: "A line of text; bind `text` to state for live values.",
    },
    ShelfTabs: {
      props: z.object({
        shelves: z.array(z.object({ id: z.string(), title: z.string() })),
        value: z.string().nullable(),
        label: z.string(),
      }),
      description: "Tabs for switching shelves (systems). Bind `value` with $bindState to the selected shelf id.",
    },
    Carousel: {
      props: z.object({
        items: z.array(z.object({ id: z.string(), label: z.string() })),
        selected: z.number(),
        spacing: z.number(),
        tilt: z.number(),
        focusScale: z.number(),
        focusDepth: z.number(),
        cardSize: vec3,
        camera: z.object({ position: vec3, fov: z.number() }),
        light: z.object({ ambient: z.number(), key: z.number(), keyPosition: vec3 }),
        saturation: z.number(),
        lightness: z.number(),
      }),
      events: ["activate"],
      description: "3D row of cartridge-like cards; the `selected` one is brought forward. Tapping a card emits `activate`.",
    },
    HintBar: {
      props: z.object({
        hints: z.array(z.object({ button, label: z.string() })),
      }),
      description: "Row of controller hints, e.g. A Open, B Back.",
    },
  },
  actions: {
    moveItem: {
      params: z.object({ delta: z.number() }),
      description: "Move the selection within the current shelf by delta.",
    },
    moveShelf: {
      params: z.object({ delta: z.number() }),
      description: "Switch to the previous (-1) or next (+1) shelf.",
    },
    launchSelected: {
      params: z.object({}),
      description: "Start the selected game or app.",
    },
    reload: {
      params: z.object({}),
      description: "Re-read library and UI files from the device.",
    },
  },
});

export type Button = z.infer<typeof button>;
