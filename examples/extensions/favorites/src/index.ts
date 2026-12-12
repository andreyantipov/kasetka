import { action, defineExtension, type Item, itemId, Library, Shell, Storage } from "@kasetka/sdk";
import { Effect, Option } from "effect";
import { z } from "zod";

/**
 * Favorites: X (or its entry in the item's options) pins whatever has focus (an app, a ROM, anything); X again unpins it.
 * Pinned items turn into gold cartridges and get a ★ filter chip on their shelf, first after All (one press down).
 * Shows the main contribution points: a source, a mark with a filter, an action, item-menu entries, a default button binding.
 */
const load = Effect.gen(function* () {
  return Option.getOrElse(yield* (yield* Storage).get<Item[]>("items"), () => [] as Item[]);
});

export default defineExtension({
  id: "favorites",
  name: "Favorites",
  permissions: ["library", "shell"],

  sources: {
    items: {
      description: "Everything pinned with favorites/toggle, most recent first.",
      // Marks them ★ on every shelf: a gold cartridge everywhere, and a ★ chip right after All.
      run: () =>
        Effect.gen(function* () {
          const items = yield* load;
          yield* (yield* Library).mark("★", items.map(itemId), { finish: "gold", filter: "★", order: -1 });
          return items;
        }),
    },
  },

  // Off the bar (the ★ chip is the way in); still listed in the menu under Library.
  shelves: [{ id: "favorites", title: "★", bar: false, source: { from: "favorites/items" } }],

  actions: {
    toggle: action({
      params: z.object({}),
      description: "Pin or unpin the focused item.",
      run: () =>
        Effect.gen(function* () {
          const library = yield* Library;
          const focused = yield* library.focused;
          if (Option.isNone(focused)) return;
          const { cover: _, ...item } = focused.value; // covers are looked up again on every reload
          const items = yield* load;
          const id = itemId(item as Item);
          const pinned = items.some((i) => itemId(i) === id);
          yield* (yield* Storage).set("items", pinned ? items.filter((i) => itemId(i) !== id) : [item, ...items]);
          yield* library.reload;
          yield* (yield* Shell).notify(pinned ? `Unpinned ${item.title}` : `★ ${item.title}`);
        }),
    }),
  },

  itemMenu: {
    entries: (item) =>
      Effect.map(load, (items) => {
        const pinned = items.some((i) => itemId(i) === itemId(item));
        return [{ title: pinned ? "Remove from ★ Favorites" : "Add to ★ Favorites", action: "favorites/toggle" }];
      }),
  },
  bindings: { x: { action: "favorites/toggle" } },
});
