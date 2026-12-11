import { z } from "zod";

/** Status items sit in a pill (light/dark) or as plain text, e.g. inside the MenuBar. */
export const statusTone = z.enum(["light", "dark", "plain"]);
/** Shelves as the bar shows them (/library/bar). */
export const shelfList = z.array(z.object({ id: z.string(), title: z.string(), count: z.number().optional() }));
