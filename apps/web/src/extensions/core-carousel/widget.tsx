import { media, widget } from "@kasetka/sdk";
import { z } from "zod";
import { Carousel as CarouselView } from "./Carousel";

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const itemView = z.object({ id: z.string(), label: z.string(), kind: z.string(), platform: z.string(), icon: z.string(), cover: z.string() });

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
    }),
    events: ["activate"],
    description:
      "3D row of game media; the `selected` one comes forward. Each item is drawn as its platform's media (`platforms`, bind to /library/platforms), else `fallback`; labels show cover art, the app icon, or a generated cover. Tapping the focused one emits `activate`.",
  },
  ({ props, emit }) => <CarouselView {...props} onActivate={() => emit("activate")} />,
);
