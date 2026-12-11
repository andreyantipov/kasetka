import { createStateStore } from "@json-render/react";
import type { Emulators, Item } from "@kasetka/schema";
import { launchApp, launchIntent } from "../bridge";
import { buildShelves, loadRules, romIntent, type Shelf } from "./library";

/**
 * App state lives in one json-render store, addressed by JSON Pointer from specs:
 *   /ui/shelf         selected shelf id     /ui/item   selected index on that shelf
 *   /view/*           values derived for display, so specs never need dynamic paths
 * Shelves and emulator templates are kept outside the store: specs only see /view.
 */
export const store = createStateStore({});

let shelves: Shelf[] = [];
let emulators: Emulators = {};

const currentShelf = (): Shelf | undefined => shelves.find((s) => s.id === store.get("/ui/shelf")) ?? shelves[0];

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

export function load(): void {
  const rules = loadRules();
  emulators = rules.emulators;
  shelves = buildShelves(rules.library);
  derive();
}

let lastShelf: unknown;
store.subscribe(() => {
  // A shelf picked by touch on ShelfTabs writes /ui/shelf directly: start that shelf from its first item.
  const shelf = store.get("/ui/shelf");
  if (lastShelf !== undefined && shelf !== lastShelf) store.set("/ui/item", 0);
  lastShelf = shelf;
  derive();
});

export const actions = {
  moveItem: async (params?: { delta: number }) => {
    store.set("/ui/item", Number(store.get("/ui/item") ?? 0) + Number(params?.delta ?? 0));
  },
  moveShelf: async (params?: { delta: number }) => {
    if (shelves.length === 0) return;
    const at = Math.max(0, shelves.findIndex((s) => s.id === currentShelf()?.id));
    const next = shelves[(at + Number(params?.delta ?? 0) + shelves.length) % shelves.length];
    store.set("/ui/shelf", next.id);
  },
  openShelf: async (params?: { id: string }) => {
    if (shelves.some((s) => s.id === params?.id)) store.set("/ui/shelf", params!.id);
  },
  launchSelected: async () => {
    const item = currentShelf()?.items[Number(store.get("/ui/item") ?? 0)];
    if (!item) return;
    if (item.kind === "app") {
      launchApp(item.package);
      return;
    }
    const intent = romIntent(emulators, item);
    if (!intent) console.error(`kasetka: no emulator "${item.emulator}" in emulators.json`);
    else if (!launchIntent(intent)) console.error("kasetka: could not start", item.emulator, "for", item.path);
  },
  reload: async () => load(),
};
