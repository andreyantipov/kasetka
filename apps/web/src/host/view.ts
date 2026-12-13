import { createStateStore } from "@json-render/react";
import { type Item, itemId } from "@kasetka/schema";
import type { CurrentShelf, FilterView, ItemView, MarkStyle, MenuSection, Notice, NoticeInit, Platform, Shelf, ShelfView } from "@kasetka/sdk";
import { paths } from "@kasetka/sdk";

/**
 * The state screens bind to (the contract is `paths` in @kasetka/sdk): the library as views, which shelf is open,
 * its platform filter, which item has focus, the menu, the screen stack. Specs never compute; everything they show is here.
 */
export const store = createStateStore({});

let shelves: ReadonlyArray<Shelf> = [];
let platforms: Readonly<Record<string, Platform>> = {};
let menu: ReadonlyArray<MenuSection> = [];
/** Focused item per shelf and filter ("games|gba"), so coming back returns to where you were. */
const focus = new Map<string, string>();
/** Item ids carrying each mark (Library.mark). */
const marks = new Map<string, ReadonlySet<string>>();
/** Platform filter per shelf ("" = all). */
const filters = new Map<string, string>();
/** Text search per shelf ("" = none). */
const queries = new Map<string, string>();
/** The Search chip has the focus instead of the items (paths.searchFocus). */
let searchFocus = false;
export const searchFocused = () => searchFocus;
export function focusSearch(on: boolean): void {
  searchFocus = on;
  store.set(paths.searchFocus, on);
}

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
  marks: [...marks].flatMap(([mark, ids]) => (ids.has(itemId(item)) ? [mark] : [])),
  verb: [...marks].map(([mark, ids]) => (ids.has(itemId(item)) ? markStyles[mark]?.verb : undefined)).find((v): v is string => !!v) ?? "",
});

const markStyles: Record<string, MarkStyle> = {};

export function setMarks(mark: string, ids: ReadonlyArray<string>, style: MarkStyle = { badge: true }): void {
  marks.set(mark, new Set(ids));
  markStyles[mark] = style;
  put(paths.marks, { ...markStyles });
  derive();
}
const shelfView = (s: Shelf): ShelfView => ({ id: s.id, title: s.title, count: s.items.length });

export const allShelves = () => shelves;
export const barShelves = () => shelves.filter((s) => s.bar);

export function currentShelf(): Shelf | undefined {
  const id = store.get(paths.shelf);
  return shelves.find((s) => s.id === id) ?? barShelves()[0] ?? shelves[0];
}

/** The platforms on a shelf, in order of appearance; a filter is offered only when there are two or more. */
export function filtersOf(shelf: Shelf): FilterView[] {
  const counts = new Map<string, number>();
  for (const item of shelf.items) counts.set(item.platform ?? "", (counts.get(item.platform ?? "") ?? 0) + 1);
  // Marks that ask for a filter (e.g. ▶ Running) come right after All, when any item here has them.
  const byMark = Object.entries(markStyles)
    .sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0))
    .flatMap(([mark, style]) => {
      const ids = marks.get(mark);
      const count = style.filter && ids ? shelf.items.filter((i) => ids.has(itemId(i))).length : 0;
      return count ? [{ id: `${MARK_FILTER}${mark}`, title: style.filter as string, count }] : [];
    });
  if (counts.size < 2 && byMark.length === 0) return [];
  return [
    { id: "", title: "All", count: shelf.items.length },
    ...byMark,
    ...(counts.size < 2 ? [] : [...counts].map(([id, count]) => ({ id, title: platforms[id]?.short ?? (id || "Other"), count }))),
  ];
}
/** Filter ids for marks start with this (platform ids never do). */
const MARK_FILTER = "mark:";

const filterOf = (shelf: Shelf) => {
  const f = filters.get(shelf.id) ?? "";
  return filtersOf(shelf).some((x) => x.id === f) ? f : "";
};
/** The items the open filter lets through. */
const filtered = (shelf: Shelf): ReadonlyArray<Item> => {
  const f = filterOf(shelf);
  if (f.startsWith(MARK_FILTER)) {
    const ids = marks.get(f.slice(MARK_FILTER.length));
    return shelf.items.filter((i) => ids?.has(itemId(i)));
  }
  return f ? shelf.items.filter((i) => (i.platform ?? "") === f) : shelf.items;
};
export const queryOf = (shelf: Shelf) => queries.get(shelf.id) ?? "";
/** The items the open filter and the search let through. */
export const visible = (shelf: Shelf): ReadonlyArray<Item> => {
  const q = queryOf(shelf).trim().toLowerCase();
  const items = filtered(shelf);
  return q ? items.filter((i) => i.title.toLowerCase().includes(q)) : items;
};

/** Searches the open shelf by title ("" ends the search). */
export function setQuery(text: string): void {
  const shelf = currentShelf();
  if (!shelf) return;
  queries.set(shelf.id, text);
  derive();
}
const focusKey = (shelf: Shelf) => `${shelf.id}|${filterOf(shelf)}`;

function focusIndex(shelf: Shelf): number {
  const id = focus.get(focusKey(shelf));
  return Math.max(0, visible(shelf).findIndex((i) => itemId(i) === id));
}

export function focusedItem(): Item | undefined {
  const shelf = currentShelf();
  return shelf && visible(shelf)[focusIndex(shelf)];
}

export function setLibrary(next: ReadonlyArray<Shelf>, nextPlatforms: Readonly<Record<string, Platform>>): void {
  shelves = next;
  platforms = nextPlatforms;
  store.set(paths.platforms, Object.fromEntries(Object.entries(platforms).map(([id, p]) => [id, { title: p.title, short: p.short, media: p.media }])));
  derive();
}

export function setMenu(sections: ReadonlyArray<MenuSection>): void {
  menu = sections;
  derive();
}

export function openShelf(id: string, item?: string): void {
  const shelf = shelves.find((s) => s.id === id);
  if (!shelf) return;
  if (item && shelf.items.some((i) => itemId(i) === item)) {
    // Shown under the shelf's current filter and search, or under All with no search.
    if (!visible(shelf).some((i) => itemId(i) === item)) {
      filters.set(shelf.id, "");
      queries.set(shelf.id, "");
    }
    focus.set(focusKey(shelf), item);
  }
  focusSearch(false);
  store.set(paths.shelf, id);
  derive();
}

export function step(delta: number): void {
  const shelf = currentShelf();
  const items = shelf ? visible(shelf) : [];
  if (!shelf || items.length === 0) return;
  // Wraps around, everywhere: right from the last item goes to the first.
  const next = (((focusIndex(shelf) + delta) % items.length) + items.length) % items.length;
  focus.set(focusKey(shelf), itemId(items[next]));
  derive();
}

/** What a step did: moved, moved past an end back to the other, or nothing to move to. */
export type StepResult = "moved" | "wrapped" | "none";

export function stepShelf(delta: number): StepResult {
  const bar = barShelves();
  if (bar.length < 2) return "none";
  const at = bar.findIndex((s) => s.id === currentShelf()?.id);
  // From a shelf outside the bar (opened from the menu), L/R lands on the bar's ends.
  const next = at < 0 ? (delta > 0 ? 0 : bar.length - 1) : (at + delta + bar.length) % bar.length;
  focusSearch(false);
  store.set(paths.shelf, bar[next].id);
  return at >= 0 && (at + delta < 0 || at + delta >= bar.length) ? "wrapped" : "moved";
}

/** Shows only one platform on the open shelf ("" = all). */
export function setFilter(id: string): void {
  const shelf = currentShelf();
  if (shelf) store.set(paths.filter, filtersOf(shelf).some((f) => f.id === id) ? id : "");
}

/** Whether a step up the filters (delta -1) would leave the first one: the way to the search above them. */
export function atFirstFilter(): boolean {
  const shelf = currentShelf();
  const all = shelf ? filtersOf(shelf) : [];
  return !shelf || all.length < 2 || all.findIndex((f) => f.id === filterOf(shelf)) <= 0;
}

/** The previous (-1) or next (+1) platform filter of the open shelf, wrapping around. */
export function stepFilter(delta: number): StepResult {
  const shelf = currentShelf();
  const all = shelf ? filtersOf(shelf) : [];
  if (!shelf || all.length < 2) return "none";
  const at = Math.max(0, all.findIndex((f) => f.id === filterOf(shelf)));
  setFilter(all[(at + delta + all.length) % all.length].id);
  return at + delta < 0 || at + delta >= all.length ? "wrapped" : "moved";
}

const noNav: Nav = { home: "", stack: [] };
/** The stored object itself (stable between changes, as React's useSyncExternalStore needs). */
export const nav = (): Nav => (store.get("/nav") as Nav | undefined) ?? noNav;

export function setNav(next: Nav): void {
  // The open shelf's own screen stays at the bottom whatever is pushed or popped above it.
  const stack = shelfScreen && !next.stack.includes(shelfScreen) ? [shelfScreen, ...next.stack] : next.stack;
  store.set("/nav", { ...next, stack, overlay: stack.some((s) => s !== shelfScreen), menu: stack.includes("core.ui/menu") });
  derive();
}

/** The screen showing the open shelf instead of the layout (Shelf.screen), if any: the bottom of the stack. */
let shelfScreen: string | undefined;
export const currentShelfScreen = () => shelfScreen;

/** Opens the open shelf's own screen and closes the previous shelf's, keeping whatever is open above them. */
function syncShelfScreen(shelf: Shelf | undefined): void {
  const want = shelf?.screen;
  if (want === shelfScreen) return;
  const n = nav();
  let stack = n.stack.filter((s) => s !== shelfScreen);
  if (want) stack = [want, ...stack.filter((s) => s !== want)];
  shelfScreen = want;
  store.set("/nav", { ...n, stack, overlay: stack.some((s) => s !== want) });
}

/** At most this many notifications on screen; a new one pushes the oldest out. */
const MAX_NOTICES = 3;
let noticeId = 0;

/** Posts a notification (Shell.notify); it removes itself after its ttl. */
export function notify(init: string | NoticeInit, now = Date.now()): Notice {
  const n = typeof init === "string" ? { text: init } : init;
  const tone = n.tone ?? "info";
  const notice: Notice = {
    id: `n${++noticeId}`,
    text: n.text,
    title: n.title ?? "",
    icon: n.icon ?? "",
    tone,
    ttl: n.ttl ?? (tone === "critical" ? 6000 : 3000),
    key: n.key ?? "",
    at: now,
  };
  const live = ((store.get(paths.notices) as Notice[] | undefined) ?? []).filter((o) => o.at + o.ttl > now && !(notice.key && o.key === notice.key));
  store.set(paths.notices, [...live, notice].slice(-MAX_NOTICES));
  setTimeout(() => dismiss(notice.id), notice.ttl + 400);
  return notice;
}

/** Takes a notification off screen (after its exit animation, which the widget runs from `at + ttl`). */
export function dismiss(id: string): void {
  const list = (store.get(paths.notices) as Notice[] | undefined) ?? [];
  if (list.some((n) => n.id === id)) store.set(paths.notices, list.filter((n) => n.id !== id));
}

/** What was last published at /focus/index and /focus/filter; a different value there was written by a tap. */
let publishedIndex: number | undefined;
let publishedFilter: string | undefined;
let publishedShelf: string | undefined;

/** Recomputes the views; writes only what changed, so it is safe to run on every store change. */
function derive(): void {
  let shelf = currentShelf();
  if (shelf && shelf.id === publishedShelf) {
    // Writes from specs (tapping a filter chip, tapping an item) on the shelf that was already open.
    const askedFilter = store.get(paths.filter);
    if (typeof askedFilter === "string" && askedFilter !== publishedFilter) filters.set(shelf.id, askedFilter);
    const asked = store.get(paths.index);
    const items = visible(shelf);
    if (typeof asked === "number" && asked !== publishedIndex && items.length && askedFilter === publishedFilter) {
      focus.set(focusKey(shelf), itemId(items[Math.max(0, Math.min(items.length - 1, Math.round(asked)))]));
    }
    shelf = currentShelf();
  }
  const index = shelf ? focusIndex(shelf) : 0;
  const items = shelf ? visible(shelf).map(itemView) : [];
  const filter = shelf ? filterOf(shelf) : "";
  const current: CurrentShelf = {
    id: shelf?.id ?? "",
    title: shelf?.title ?? "",
    count: items.length,
    items,
    index,
    item: items[index] ?? { id: "", label: "", kind: "", platform: "", icon: "", cover: "", marks: [] },
    filters: shelf ? filtersOf(shelf) : [],
    filter,
    query: shelf ? queryOf(shelf) : "",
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
  publishedShelf = shelf?.id;
  publishedIndex = index;
  publishedFilter = filter;
  syncShelfScreen(shelf);
  if (shelf && store.get(paths.shelf) !== shelf.id) store.set(paths.shelf, shelf.id);
  if (store.get(paths.filter) !== filter) store.set(paths.filter, filter);
  if (store.get(paths.index) !== index) store.set(paths.index, index);
}

export function put(path: string, value: unknown): void {
  if (JSON.stringify(store.get(path)) !== JSON.stringify(value)) store.set(path, value);
}

// Tabs and chips bound with $bindState write /focus/* directly; keep the views in step.
store.subscribe(derive);
