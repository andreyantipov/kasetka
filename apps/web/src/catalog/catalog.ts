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
const tone = z.enum(["light", "dark"]);
/** Status items can sit in a pill (light/dark) or as plain text, e.g. inside the MenuBar. */
const statusTone = z.enum(["light", "dark", "plain"]);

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
        "Full-screen root with the theme background (theme.json: bg, dot, dotGap). Receives every gamepad button as an event of the same name; bind them with `on` to actions.",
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
    Corner: {
      props: z.object({
        position: z.enum(["top-left", "top-right", "bottom-left", "bottom-right", "top", "bottom"]),
        inset: z.string().nullable(),
        gap: z.string().nullable(),
      }),
      slots: ["default"],
      description: "Pins its children to a corner or edge of the Screen, over everything else.",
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
    Pill: {
      props: z.object({
        text: z.string(),
        button: button.nullable(),
        tone,
        size: z.enum(["sm", "md"]).nullable(),
      }),
      description: "Rounded label, optionally led by a controller-button badge. Use for titles and hints.",
    },
    Clock: {
      props: z.object({ tone: statusTone, hour12: z.boolean().nullable(), date: z.boolean().nullable() }),
      description: "Current time (with weekday and date when `date` is true), in a pill or as plain text.",
    },
    Battery: {
      props: z.object({ tone: statusTone }),
      description: "Battery level with a gauge (hidden where the platform does not report it).",
    },
    MenuBar: {
      props: z.object({
        brand: z.string().nullable(),
        shelves: z.array(z.object({ id: z.string(), title: z.string() })),
        value: z.string().nullable(),
        label: z.string(),
        prevButton: button.nullable(),
        nextButton: button.nullable(),
      }),
      slots: ["default"],
      description:
        "Thin translucent strip across the top: brand, then shelves as menu titles (the open one highlighted), and its children (status items like Battery, Clock) on the right. Bind `value` with $bindState to the selected shelf id.",
    },
    ShelfTabs: {
      props: z.object({
        shelves: z.array(z.object({ id: z.string(), title: z.string() })),
        value: z.string().nullable(),
        label: z.string(),
        prevButton: button.nullable(),
        nextButton: button.nullable(),
        uppercase: z.boolean().nullable(),
      }),
      description:
        "Tabs for switching shelves (systems), between badges for the buttons that switch them. Bind `value` with $bindState to the selected shelf id.",
    },
    Carousel: {
      props: z.object({
        items: z.array(z.object({ id: z.string(), label: z.string(), icon: z.string(), kind: z.string() })),
        selected: z.number(),
        spacing: z.number(),
        sideTilt: z.number(),
        sideDepth: z.number(),
        focusScale: z.number(),
        focusDepth: z.number(),
        focusRotation: vec3,
        cartridge: z.object({
          width: z.number(),
          height: z.number(),
          depth: z.number(),
          radius: z.number(),
          shoulder: z.number(),
          color: z.string(),
          label: z.object({ inset: z.tuple([z.number(), z.number(), z.number(), z.number()]), background: z.string(), text: z.string() }),
        }),
        camera: z.object({ position: vec3, fov: z.number() }),
        light: z.object({ ambient: z.number(), key: z.number(), keyPosition: vec3 }),
        shadow: z.number(),
      }),
      events: ["activate"],
      description:
        "3D row of game cartridges; the `selected` one comes forward. Shape, size and colors come from `cartridge`; the label shows the item's icon and name. Tapping the focused one emits `activate`.",
    },
    HintBar: {
      props: z.object({
        hints: z.array(z.object({ button, label: z.string() })),
        tone,
      }),
      description: "Row of controller hints as pills, e.g. A Play, B Back.",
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
    openShelf: {
      params: z.object({ id: z.string() }),
      description: "Jump to the shelf with this id (e.g. a button that opens Apps or System).",
    },
    reload: {
      params: z.object({}),
      description: "Re-read library and UI files from the device.",
    },
  },
});

export type Button = z.infer<typeof button>;
