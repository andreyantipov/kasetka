import type { DeviceFeature } from "./state";
import type { BaseComponentProps } from "@json-render/react";
import type { Item, ShelfRule } from "@kasetka/schema";
import type { Effect } from "effect";
import type { ReactNode } from "react";
import type { z } from "zod";
import type { Capability, Permission } from "./capabilities";
import type { Platform } from "./media";
import type { MenuEntry } from "./state";

/** Controller buttons, as used in specs and bindings. */
export type Button = "a" | "b" | "x" | "y" | "l1" | "r1" | "l2" | "r2" | "start" | "select" | "up" | "down" | "left" | "right";

/**
 * Touch gestures on a screen, bound like buttons. Taps go to what was tapped; a swipe goes to the screen unless the
 * element it started on owns that direction (a carousel owns horizontal drags, a scrolling grid vertical ones).
 * (No top-edge pull: in full screen Android keeps the top edge for its own shade.)
 */
/**
 * A shoulder button held down (~0.45 s) rather than tapped. A shoulder's tap is sent on release, so the two never
 * both fire: bind `r1` and `r1Hold` to different things (e.g. sub-category and category).
 */
export type Hold = "l1Hold" | "r1Hold" | "l2Hold" | "r2Hold";
export type Gesture = "swipeLeft" | "swipeRight" | "swipeUp" | "swipeDown" | "longPress";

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

/** Fills in covers: item id → image URL, for the items it knows art for. Runs after every library rebuild. */
export interface Artwork {
  description: string;
  resolve(items: ReadonlyArray<Item>): Effect.Effect<Readonly<Record<string, string>>, never, Capability>;
}

/** Entries for the options menu of one item (Y or a long press): play, pin, app info, find a cover… */
export interface ItemMenu {
  entries(item: Item): Effect.Effect<ReadonlyArray<MenuEntry>, never, Capability>;
}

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
  /**
   * Device features it needs to work (see DeviceFeature). It still loads without them; the menu's Device section
   * marks it as not working on this install.
   */
  requires?: DeviceFeature[];
  /** Capabilities used by this extension's effects (third-party: the manifest's list is authoritative). */
  permissions?: Permission[];
  /** Catalog components, by the name specs use (PascalCase). */
  widgets?: Record<string, Widget<any>>;
  sources?: Record<string, Source>;
  /** Keyed by launcher key: "app", "rom", or a custom item type. */
  launchers?: Record<string, Launcher>;
  /** Registered as "<id>/<name>", and as "<name>" too when no other extension took it. */
  actions?: Record<string, Action<any>>;
  /** Default button/gesture → action bindings on the home screen (any layout), applied where its spec leaves one free. */
  bindings?: Partial<Record<Button | Hold | Gesture, { action: string; params?: Record<string, unknown> }>>;
  /** Platforms by id ("gba", "android"): names and the media their items are drawn as. */
  platforms?: Record<string, Platform>;
  /** Cover providers. */
  artwork?: Record<string, Artwork>;
  /** Entries for the focused item's options menu; the actions run with that item still focused. */
  itemMenu?: ItemMenu;
  /** Entries for the menu (the logo / Start), grouped under `section`. */
  menu?: Array<MenuEntry & { section: string }>;
  /** Named light/dark palettes; theme.json picks one with "use". */
  themes?: Record<string, { light: Palette; dark: Palette }>;
  /** Shelves appended to the library unless library.json already has a shelf with that id. */
  shelves?: ShelfRule[];
  /**
   * Screen specs (json-render) by name, addressed as "<id>/<name>". A screen named "home" is a layout: the user picks
   * one in the menu or with ui.json. Other screens open over home (Shell.open), like the menu.
   */
  screens?: Record<string, unknown>;
}

export const defineExtension = <E extends Extension>(extension: E): E => extension;
