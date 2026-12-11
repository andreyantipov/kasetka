import { createStateStore } from "@json-render/react";
import { type Item, itemId } from "@kasetka/schema";
import type { CurrentShelf, ItemView, MenuSection, Platform, Shelf, ShelfView } from "@kasetka/sdk";
import { paths } from "@kasetka/sdk";

/**
 * The state screens bind to (the contract is `paths` in @kasetka/sdk): the library as views, which shelf is open,
 * which item has focus on each shelf, the menu, the screen stack. Specs never compute; everything they show is here.
 */
export const store = createStateStore({});

let shelves: ReadonlyArray<Shelf> = [];
let menu: ReadonlyArray<MenuSection> = [];
/** Focused item per shelf, so coming back to a shelf returns to where you were. */
const focus = new Map<string, string>();

export interface Nav {
  /** The home screen ("<extension>/<name>"). */
  home: string;
  /** Screens open over home, top last. */
  stack: string[];
}

const itemView = (item: Item): ItemView => ({
  id: itemId(item),
  label: item.title,
  kind: item.kind,
  platform: item.platform ?? "",
  icon: item.kind === "rom" ? "" : (item.icon ?? ""),
  cover: item.cover ?? "",
});
const shelfView = (s: Shelf): ShelfView => ({ id: s.id, title: s.title, count: s.items.length });

export const allShelves = () => shelves;
export const barShelves = () => shelves.filter((s) => s.bar);

export function currentShelf(): Shelf | undefined {
  const id = store.get(paths.shelf);
  return shelves.find((s) => s.id === id) ?? barShelves()[0] ?? shelves[0];
}

function focusIndex(shelf: Shelf): number {
  const id = focus.get(shelf.id);
  return Math.max(0, shelf.items.findIndex((i) => itemId(i) === id));
}

export function focusedItem(): Item | undefined {
  const shelf = currentShelf();
  return shelf?.items[focusIndex(shelf)];
}

export function setLibrary(next: ReadonlyArray<Shelf>, platforms: Readonly<Record<string, Platform>>): void {
  shelves = next;
  store.set(paths.platforms, Object.fromEntries(Object.entries(platforms).map(([id, p]) => [id, { title: p.title, short: p.short, media: p.media }])));
  derive();
}

export function setMenu(sections: ReadonlyArray<MenuSection>): void {
  menu = sections;
  derive();
}

export function openShelf(id: string): void {
  if (shelves.some((s) => s.id === id)) store.set(paths.shelf, id);
}

export function step(delta: number): void {
  const shelf = currentShelf();
  if (!shelf || shelf.items.length === 0) return;
  const next = Math.max(0, Math.min(shelf.items.length - 1, focusIndex(shelf) + delta));
  focus.set(shelf.id, itemId(shelf.items[next]));
  derive();
}

export function stepShelf(delta: number): void {
  const bar = barShelves();
  if (bar.length === 0) return;
  const at = bar.findIndex((s) => s.id === currentShelf()?.id);
  // From a shelf outside the bar (opened from the menu), L/R lands on the bar's ends.
  const next = at < 0 ? (delta > 0 ? 0 : bar.length - 1) : (at + delta + bar.length) % bar.length;
  store.set(paths.shelf, bar[next].id);
}

const noNav: Nav = { home: "", stack: [] };
/** The stored object itself (stable between changes, as React's useSyncExternalStore needs). */
export const nav = (): Nav => (store.get("/nav") as Nav | undefined) ?? noNav;

export function setNav(next: Nav): void {
  store.set("/nav", { ...next, overlay: next.stack.length > 0 });
  derive();
}

export function notify(text: string): void {
  store.set(paths.notice, { text, at: Date.now() });
}

/** The focus index last published at /focus/index; a different value there was written by a tap. */
let publishedIndex: number | undefined;

/** Recomputes the views; writes only what changed, so it is safe to run on every store change. */
function derive(): void {
  let shelf = currentShelf();
  const asked = store.get(paths.index);
  if (shelf && typeof asked === "number" && asked !== publishedIndex && shelf.items.length) {
    focus.set(shelf.id, itemId(shelf.items[Math.max(0, Math.min(shelf.items.length - 1, Math.round(asked)))]));
    shelf = currentShelf();
  }
  const index = shelf ? focusIndex(shelf) : 0;
  const items = shelf?.items.map(itemView) ?? [];
  const current: CurrentShelf = {
    id: shelf?.id ?? "",
    title: shelf?.title ?? "",
    count: items.length,
    items,
    index,
    item: items[index] ?? { id: "", label: "", kind: "", platform: "", icon: "", cover: "" },
  };
  const { home } = nav();
  const sections = menu.map((section) => ({
    ...section,
    entries: section.entries.map((e) => ({
      ...e,
      checked:
        e.action === "kasetka/openShelf" ? e.params?.id === shelf?.id : e.action === "kasetka/setHome" ? e.params?.screen === home : (e.checked ?? false),
    })),
  }));
  put(paths.shelves, shelves.map(shelfView));
  put(paths.bar, barShelves().map(shelfView));
  put(paths.current, current);
  put(paths.menu, sections);
  if (shelf && store.get(paths.shelf) !== shelf.id) store.set(paths.shelf, shelf.id);
  publishedIndex = index;
  if (store.get(paths.index) !== index) store.set(paths.index, index);
}

function put(path: string, value: unknown): void {
  if (JSON.stringify(store.get(path)) !== JSON.stringify(value)) store.set(path, value);
}

// Tabs bound with $bindState write /focus/shelf directly; keep the views in step.
store.subscribe(derive);
