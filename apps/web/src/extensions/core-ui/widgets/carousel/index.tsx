import { z } from "zod";
import { vec3, widget } from "../../../../shared/ui/widget";
import { Carousel as CarouselView } from "./Carousel";

export const Carousel = widget(
  {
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
      "3D row of game cartridges; the `selected` one comes forward. Shape, size and colors come from `cartridge` (colors may be theme refs like var(--k-cart)); the label shows the item's icon and name. Tapping the focused one emits `activate`.",
  },
  ({ props, emit }) => <CarouselView {...props} onActivate={() => emit("activate")} />,
);
