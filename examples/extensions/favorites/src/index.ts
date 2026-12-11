import { action, defineExtension, type Item, itemId, Shell, Storage } from "@kasetka/sdk";
import { Effect, Option } from "effect";
import { z } from "zod";

/**
 * Favorites: X pins whatever is selected (an app, a ROM, anything) to a Favorites shelf; X again unpins it.
 * Shows the three main contribution points: a source, an action, and a default button binding.
 */
const load = Effect.gen(function* () {
  return Option.getOrElse(yield* (yield* Storage).get<Item[]>("items"), () => [] as Item[]);
});

export default defineExtension({
  id: "favorites",
  name: "Favorites",
  permissions: ["shell"],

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
      description: "Pin or unpin the selected item.",
      run: () =>
        Effect.gen(function* () {
          const shell = yield* Shell;
          const selected = yield* shell.selected;
          if (Option.isNone(selected)) return;
          const item = selected.value;
          const items = yield* load;
          const id = itemId(item);
          const next = items.some((i) => itemId(i) === id) ? items.filter((i) => itemId(i) !== id) : [item, ...items];
          yield* (yield* Storage).set("items", next);
          yield* shell.reload;
        }),
    }),
  },

  bindings: { x: { action: "favorites/toggle" } },
});
