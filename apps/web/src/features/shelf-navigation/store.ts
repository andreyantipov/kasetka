import { createStateStore } from "@json-render/react";
import type { Emulators, Item } from "@kasetka/schema";
import type { LibrarySnapshot } from "../library/Library";
import type { Shelf } from "../library/model";

/**
 * App state lives in one json-render store, addressed by JSON Pointer from specs:
 *   /ui/shelf   selected shelf id      /ui/item   selected index on that shelf
 *   /view/*     values derived for display, so specs never need dynamic paths
 * Shelves and emulator templates stay outside the store: specs only see /view.
 */
export const store = createStateStore({});

let shelves: Shelf[] = [];
let emulators: Emulators = {};

export const currentShelf = (): Shelf | undefined => shelves.find((s) => s.id === store.get("/ui/shelf")) ?? shelves[0];
export const selectedItem = (): Item | undefined => currentShelf()?.items[Number(store.get("/ui/item") ?? 0)];
export const currentEmulators = (): Emulators => emulators;
export const shelfIds = (): string[] => shelves.map((s) => s.id);

function itemView(item: Item) {
  return item.kind === "app"
    ? { id: item.package, label: item.title, icon: item.icon ?? "", kind: "app" }
    : { id: item.path, label: item.title, icon: "", kind: "rom" };
}

/** Recomputes /view from shelves and /ui; only writes what changed, so it is safe to call from a subscription. */
function derive(): void {
  const shelf = currentShelf();
  const items = shelf?.items ?? [];
  const index = Math.max(0, Math.min(items.length - 1, Number(store.get("/ui/item") ?? 0)));
  const view = {
    shelves: shelves.map((s) => ({ id: s.id, title: s.title })),
    shelfId: shelf?.id ?? null,
    shelfTitle: shelf?.title ?? "",
    items: items.map(itemView),
    index,
    count: items.length,
    current: { label: items[index]?.title ?? "" },
  };
  if (JSON.stringify(store.get("/view")) !== JSON.stringify(view)) store.set("/view", view);
  if (store.get("/ui/item") !== index) store.set("/ui/item", index);
  if (shelf && store.get("/ui/shelf") !== shelf.id) store.set("/ui/shelf", shelf.id);
}

export function setLibrary(snapshot: LibrarySnapshot): void {
  shelves = snapshot.shelves;
  emulators = snapshot.emulators;
  derive();
}

let lastShelf: unknown;
store.subscribe(() => {
  // A shelf picked by touch writes /ui/shelf directly: start that shelf from its first item.
  const shelf = store.get("/ui/shelf");
  if (lastShelf !== undefined && shelf !== lastShelf) store.set("/ui/item", 0);
  lastShelf = shelf;
  derive();
});
