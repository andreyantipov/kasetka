import type { BaseComponentProps } from "@json-render/react";
import type { ReactNode } from "react";
import { z } from "zod";
import type { Button } from "../input/pad";

/**
 * A widget is one catalog entry: the props schema and description an agent or spec author sees,
 * plus the component that renders it. app/catalog.ts and app/registry.tsx assemble them.
 */
export interface Widget<P extends z.ZodType> {
  definition: { props: P; slots?: string[]; events?: string[]; description: string };
  component: (ctx: BaseComponentProps<z.output<P>>) => ReactNode;
}

export const widget = <P extends z.ZodType>(definition: Widget<P>["definition"], component: Widget<P>["component"]): Widget<P> => ({
  definition,
  component,
});

/** Controller buttons as spec values. */
export const button = z.enum(["a", "b", "x", "y", "l1", "r1", "l2", "r2", "start", "select", "up", "down", "left", "right"]) satisfies z.ZodType<Button>;
export const vec3 = z.tuple([z.number(), z.number(), z.number()]);
export const tone = z.enum(["light", "dark"]);
/** Status items sit in a pill (light/dark) or as plain text, e.g. inside the MenuBar. */
export const statusTone = z.enum(["light", "dark", "plain"]);
export const shelfList = z.array(z.object({ id: z.string(), title: z.string() }));
