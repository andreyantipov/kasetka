import { createStateStore } from "@json-render/react";
import type { Library, Shelf } from "@kasetka/schema";
import { launchApp, listApps, readConfig } from "../bridge";

/**
 * App state lives in one json-render store, addressed by JSON Pointer from specs:
 *   /library          the library (from /sdcard/kasetka/library.json, or built from installed apps)
 *   /ui/shelf         selected shelf id     /ui/item   selected index on that shelf
 *   /view/*           values derived from the above, so specs never need dynamic paths
 */
export const store = createStateStore({});

function loadLibrary(): Library {
  const fromDevice = readConfig<Library>("library.json");
  if (fromDevice) return fromDevice;
  // No library file yet: one shelf with every launchable app, so a fresh install shows something useful.
  return {
    version: 1,
    shelves: [
      {
        id: "apps",
        title: "Apps",
        items: listApps().map((app) => ({ kind: "app" as const, title: app.label, package: app.package })),
      },
    ],
  };
}

const library = (): Library => store.get("/library") as Library;
const shelves = (): Shelf[] => library()?.shelves ?? [];
const currentShelf = (): Shelf | undefined => shelves().find((s) => s.id === store.get("/ui/shelf")) ?? shelves()[0];

function itemId(item: Shelf["items"][number]): string {
  return item.kind === "app" ? item.package : item.path;
}

/** Recomputes /view from /library and /ui; only writes what changed, so it is safe to call from a subscription. */
function derive(): void {
  const shelf = currentShelf();
  const items = shelf?.items ?? [];
  const index = Math.max(0, Math.min(items.length - 1, Number(store.get("/ui/item") ?? 0)));
  const view = {
    shelves: shelves().map((s) => ({ id: s.id, title: s.title })),
    shelfId: shelf?.id ?? null,
    items: items.map((item) => ({ id: itemId(item), label: item.title })),
    index,
    current: { label: items[index]?.title ?? "" },
  };
  if (JSON.stringify(store.get("/view")) !== JSON.stringify(view)) store.set("/view", view);
  if (store.get("/ui/item") !== index) store.set("/ui/item", index);
  if (shelf && store.get("/ui/shelf") !== shelf.id) store.set("/ui/shelf", shelf.id);
}

export function load(): void {
  store.set("/library", loadLibrary());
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
    const list = shelves();
    if (list.length === 0) return;
    const at = Math.max(0, list.findIndex((s) => s.id === currentShelf()?.id));
    const next = list[(at + Number(params?.delta ?? 0) + list.length) % list.length];
    store.set("/ui/shelf", next.id);
  },
  launchSelected: async () => {
    const item = currentShelf()?.items[Number(store.get("/ui/item") ?? 0)];
    if (!item) return;
    if (item.kind === "app") launchApp(item.package);
    else console.warn("ROM launching is not implemented yet:", item.path);
  },
  reload: async () => load(),
};
