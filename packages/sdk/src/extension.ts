import type { BaseComponentProps } from "@json-render/react";
import type { Item, ShelfRule } from "@kasetka/schema";
import type { Effect } from "effect";
import type { ReactNode } from "react";
import type { z } from "zod";
import type { Capability, Permission } from "./capabilities";

/** Controller buttons, as used in specs and bindings. */
export type Button = "a" | "b" | "x" | "y" | "l1" | "r1" | "l2" | "r2" | "start" | "select" | "up" | "down" | "left" | "right";

/** A UI building block specs can use by name: props schema + description (what spec authors and agents see) + component. */
export interface Widget<P extends z.ZodType = z.ZodType> {
  definition: { props: P; slots?: string[]; events?: string[]; description: string };
  component: (ctx: BaseComponentProps<z.output<P>>) => ReactNode;
}

export const widget = <P extends z.ZodType>(definition: Widget<P>["definition"], component: Widget<P>["component"]): Widget<P> => ({
  definition,
  component,
});

/** Produces shelf items. Referenced from library.json as { "source": { "from": "<extension>/<name>", "params": … } }. */
export interface Source {
  description: string;
  run(params: Record<string, unknown>): Effect.Effect<ReadonlyArray<Item>, never, Capability>;
}

/** Starts items of one kind ("app", "rom") or custom `type`. */
export interface Launcher {
  description: string;
  launch(item: Item): Effect.Effect<void, unknown, Capability>;
}

/** Something a spec or a button binding can trigger, e.g. { "action": "favorites/toggle" }. */
export interface Action<P extends z.ZodType = z.ZodType> {
  params: P;
  description: string;
  run(params: z.output<P>): Effect.Effect<void, unknown, Capability>;
}

export const action = <P extends z.ZodType>(a: Action<P>): Action<P> => a;

export interface Palette {
  [token: string]: string;
}

/**
 * An extension: a set of contributions to the shell. The shell itself is built from extensions;
 * third-party ones load from /sdcard/kasetka/extensions/<id>/.
 */
export interface Extension {
  id: string;
  name: string;
  /** Capabilities used by this extension's effects (third-party: the manifest's list is authoritative). */
  permissions?: Permission[];
  /** Catalog components, by the name specs use (PascalCase). */
  widgets?: Record<string, Widget<any>>;
  sources?: Record<string, Source>;
  /** Keyed by launcher key: "app", "rom", or a custom item type. */
  launchers?: Record<string, Launcher>;
  /** Registered as "<id>/<name>", and as "<name>" too when no other extension took it. */
  actions?: Record<string, Action<any>>;
  /** Default button → action bindings on the home screen, applied where the screen spec leaves a button free. */
  bindings?: Partial<Record<Button, { action: string; params?: Record<string, unknown> }>>;
  /** Named light/dark palettes; theme.json picks one with "use". */
  themes?: Record<string, { light: Palette; dark: Palette }>;
  /** Shelves appended to the library unless library.json already has a shelf with that id. */
  shelves?: ShelfRule[];
  /** Screen specs by name (json-render), e.g. "home". */
  screens?: Record<string, unknown>;
}

export const defineExtension = <E extends Extension>(extension: E): E => extension;
