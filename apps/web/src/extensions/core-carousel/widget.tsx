import { useBoundProp } from "@json-render/react";
import { media, widget } from "@kasetka/sdk";
import { z } from "zod";
import { Carousel as CarouselView } from "./Carousel";

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const itemView = z.object({ id: z.string(), label: z.string(), kind: z.string(), platform: z.string(), icon: z.string(), cover: z.string(),
        marks: z.array(z.string()).default([]), verb: z.string().default("") });

export const Carousel = widget(
  {
    props: z.object({
      items: z.array(itemView),
      selected: z.number(),
      platforms: z.record(z.string(), z.object({ short: z.string(), media })),
      fallback: media,
      gap: z.number(),
      sideTilt: z.number(),
      sideDepth: z.number(),
      focusScale: z.number(),
      focusDepth: z.number(),
      focusRotation: vec3,
      camera: z.object({ position: vec3, fov: z.number() }),
      light: z.object({ ambient: z.number(), key: z.number(), keyPosition: vec3 }),
      shadow: z.number(),
      /** Bind to /library/current/id and /focus/filter: a change plays the row-switch animation. */
      group: z.string().nullable().optional(),
      filter: z.string().nullable().optional(),
      /** Bind to /library/marks: how marked items look (e.g. favorites as gold cartridges). */
      marks: z.record(z.string(), z.object({ badge: z.boolean().optional(), finish: z.enum(["gold", "silver", "clear"]).optional(), glow: z.string().optional() })).nullable().optional(),
    }),
    events: ["activate"],
    description:
      "3D row of game media; the `selected` one comes forward (bind with $bindState to /focus/index). Each item is drawn as its platform's media (`platforms`, bind to /library/platforms), else `fallback`; labels show cover art, the app icon, or a generated cover. Touch: drag sideways to browse, tap an item to focus it, tap the focused one to emit `activate`.",
  },
  ({ props, emit, bindings }) => {
    const [selected, setSelected] = useBoundProp(props.selected, bindings?.selected);
    return (
      <CarouselView
        {...props}
        group={`${props.group ?? ""}|${props.filter ?? ""}`}
        markStyles={props.marks ?? {}}
        selected={selected ?? 0}
        onSelect={(i) => setSelected(i)}
        onActivate={() => emit("activate")}
      />
    );
  },
);
