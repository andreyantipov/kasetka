import { action, defineExtension, type Item, itemId, Library, Shell, Storage } from "@kasetka/sdk";
import { Effect, Option } from "effect";
import { z } from "zod";

/**
 * Favorites: X (or a long press) pins whatever has focus (an app, a ROM, anything) to a ★ shelf; X again unpins it.
 * Shows the main contribution points: a source, a shelf, an action, a menu entry and a default button binding.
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
      run: () => load,
    },
  },

  shelves: [{ id: "favorites", title: "★", source: { from: "favorites/items" } }],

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

  menu: [{ section: "Library", title: "★ Favorites", action: "kasetka/openShelf", params: { id: "favorites" } }],
  bindings: { x: { action: "favorites/toggle" }, longPress: { action: "favorites/toggle" } },
});
