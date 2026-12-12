import { action, Config, defineExtension, type Item, Library, Net, Shell, State } from "@kasetka/sdk";
import { Effect, Option } from "effect";
import { z } from "zod";
import { catalog, itemOf, type Listing, listing, priceOf } from "./catalog";
import { StoreListing } from "./widgets";

/**
 * The Store tab: what kasetka's store sells — homebrew games and Android apps — as items on a shelf, each in its
 * system's media, with the platform filters and a Free chip. A opens a listing over home. The catalog's address is
 * the device's own setting, /sdcard/kasetka/store.json ({ "catalog": "https://…/v1/catalog" }), so nothing about a
 * particular store is built in. Nothing is sold yet: Get says so.
 */
const STATE = "/ext/core.store/listing";

/** Shown alone on the shelf when there is no store to read, saying what to do. */
const notice = (id: string, title: string, text: string): Item => ({ kind: "custom", type: "store-notice", id, title, platform: "store", data: { text } });

const load = Effect.gen(function* () {
  const config = yield* (yield* Config).read<{ catalog?: string }>("store.json");
  const url = Option.getOrUndefined(config)?.catalog;
  if (!url) return [notice("setup", "Set up the store", "Put the catalog's address in /sdcard/kasetka/store.json")];
  const body = yield* (yield* Net).get(url).pipe(Effect.option);
  if (Option.isNone(body)) return [notice("offline", "Store offline", "Could not reach the store; Reload to try again")];
  let parsed: unknown;
  try {
    parsed = JSON.parse(body.value);
  } catch {
    parsed = null;
  }
  const result = catalog.safeParse(parsed);
  if (!result.success) return [notice("unknown", "Store needs an update", "The store's catalog is newer than this kasetka")];
  const items = result.data.items.map((l) => itemOf(l, url));
  // Free things get a chip of their own after All.
  yield* (yield* Library).mark("free", result.data.items.filter((l) => l.price === 0).map((l) => `store-listing:${l.id}`), { badge: false, filter: "Free" });
  return items;
});

const close = Effect.flatMap(Shell, (shell) => shell.back);

export default defineExtension({
  id: "core.store",
  name: "Store",
  permissions: ["net", "config", "shell", "library"],
  widgets: { StoreListing },
  screens: {
    listing: {
      root: "overlay",
      elements: {
        overlay: {
          type: "Overlay",
          props: { dim: 0.35 },
          children: ["card"],
          on: {
            a: { action: "core.store/get" },
            b: { action: "core.store/close" },
            start: { action: "core.store/close" },
            dismiss: { action: "core.store/close" },
            swipeDown: { action: "core.store/close" },
          },
        },
        card: {
          type: "StoreListing",
          props: { listing: { $state: STATE }, platform: { $state: "/ext/core.store/platform" } },
          on: { get: { action: "core.store/get" } },
        },
      },
    },
  },
  shelves: [{ id: "store", title: "Store", source: { from: "core.store/listings" } }],
  sources: {
    listings: {
      description: "The store's catalog as items (from the address in store.json), or one item saying why there is none.",
      run: () => load,
    },
  },
  platforms: {
    store: {
      title: "Store",
      short: "Store",
      media: {
        width: 1.08,
        height: 1.42,
        depth: 0.07,
        radius: 0.05,
        notch: 0.22,
        shoulder: 0,
        ridges: 0,
        idle: "hover",
        color: "var(--k-cart)",
        label: { inset: [0.2, 0.07, 0.07, 0.07], background: "var(--k-cart-label)", text: "var(--k-cart-label-fg)", spine: 0, spineColor: "var(--k-cart)" },
      },
    },
  },
  launchers: {
    "store-listing": {
      description: "Opens a store listing over home.",
      launch: (item) =>
        Effect.gen(function* () {
          if (item.kind !== "custom") return;
          const l = listing.safeParse(item.data);
          if (!l.success) return;
          const platforms = yield* (yield* Library).platforms;
          const state = yield* State;
          yield* state.write("listing", { ...l.data, cover: item.cover ?? l.data.cover });
          yield* state.write("platform", platforms[l.data.platform]?.title ?? l.data.platform);
          yield* (yield* Shell).open("core.store/listing");
        }),
    },
    "store-notice": {
      description: "Says why the store has nothing to show.",
      launch: (item) =>
        Effect.flatMap(Shell, (shell) =>
          shell.notify({ tone: "info", icon: "i", title: item.title, text: String((item.kind === "custom" && (item.data as { text?: string } | undefined)?.text) || "") }),
        ),
    },
  },
  actions: {
    get: action({
      params: z.object({}),
      description: "Get (or buy) the open listing. Nothing is sold yet, so it says so.",
      run: () =>
        Effect.gen(function* () {
          const l = yield* (yield* State).read<Listing>(STATE);
          if (!l) return;
          yield* (yield* Shell).notify({ tone: "info", icon: "i", title: l.title, text: l.price === 0 ? "Downloads are coming soon" : `${priceOf(l)} · sales are coming soon` });
        }),
    }),
    close: action({ params: z.object({}), description: "Close the open listing.", run: () => close }),
  },
});
