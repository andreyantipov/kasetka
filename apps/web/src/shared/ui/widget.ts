import { z } from "zod";
import type { Button } from "@kasetka/sdk";

export { widget, type Widget } from "@kasetka/sdk";

/** Controller buttons as spec values. */
export const button = z.enum(["a", "b", "x", "y", "l1", "r1", "l2", "r2", "start", "select", "up", "down", "left", "right"]) satisfies z.ZodType<Button>;
export const vec3 = z.tuple([z.number(), z.number(), z.number()]);
export const tone = z.enum(["light", "dark"]);
/** Status items sit in a pill (light/dark) or as plain text, e.g. inside the MenuBar. */
export const statusTone = z.enum(["light", "dark", "plain"]);
export const shelfList = z.array(z.object({ id: z.string(), title: z.string() }));
