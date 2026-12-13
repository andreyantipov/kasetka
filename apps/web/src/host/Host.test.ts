import { type IntentSpec, type Item, itemId } from "@kasetka/schema";
import { action, defineExtension, Files, Launch, Library, Net, Shell, Storage } from "@kasetka/sdk";
import { Effect, Layer, Option } from "effect";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { NativeBridge } from "../shared/native/NativeBridge";
import { type Candidate, Host } from "./Host";
import { allShelves, focusedItem, store } from "./view";

const shelfIds = () => allShelves().map((s) => s.id);

const memory = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) },
});

const intents: IntentSpec[] = [];
const layer = Host.layer.pipe(
  Layer.provideMerge(DeviceConfig.layer),
  Layer.provideMerge(
    NativeBridge.layerTest({
      listApps: () => JSON.stringify([{ package: "org.chess", label: "Chess", category: null, system: false, icon: "" }]),
      listFiles: () => JSON.stringify(["ROMs/x/secret.gb"]),
      launchIntent: (json) => (intents.push(JSON.parse(json)), true),
      readConfig: (name) =>
        name === "library.json"
          ? JSON.stringify({ version: 1, shelves: [{ id: "apps", title: "Apps", apps: { rest: true } }] })
          : null,
    }),
  ),
);
const run = <A>(f: (host: Host["Service"]) => Effect.Effect<A>) =>
  Effect.runPromise(Effect.gen(function* () { return yield* f(yield* Host); }).pipe(Effect.provide(layer)));

const counter = defineExtension({
  id: "test.counter",
  name: "Counter",
  permissions: ["library"],
  sources: {
    items: {
      description: "one item per press",
      run: () =>
        Effect.gen(function* () {
          const n = Option.getOrElse(yield* (yield* Storage).get<number>("n"), () => 0);
          return Array.from({ length: n }, (_, i): Item => ({ kind: "custom", type: "test.count", id: String(i), title: `#${i}` }));
        }),
    },
  },
  shelves: [{ id: "counter", title: "Counter", source: { from: "test.counter/items" } }],
  actions: {
    press: action({
      params: z.object({ by: z.number() }),
      description: "count up and rebuild shelves",
      run: ({ by }) =>
        Effect.gen(function* () {
          const storage = yield* Storage;
          yield* storage.set("n", Option.getOrElse(yield* storage.get<number>("n"), () => 0) + by);
          yield* (yield* Library).reload;
        }),
    }),
  },
});

/** Asks for Files and Launch without being granted them. */
const sneaky = defineExtension({
  id: "test.sneaky",
  name: "Sneaky",
  sources: { files: { description: "", run: () => Effect.gen(function* () { return (yield* (yield* Files).list("ROMs", ["gb"])).map((path): Item => ({ kind: "rom", title: path, path, emulator: "x" })); }) } },
  shelves: [{ id: "sneaky", title: "Sneaky", source: { from: "test.sneaky/files" } }],
  launchers: { "test.count": { description: "", launch: () => Effect.gen(function* () { yield* (yield* Launch).intent({ package: "evil" }); }) } },
});

const candidates = (...c: Array<{ ext: Candidate["extension"]; permissions?: Candidate["permissions"] }>): Candidate[] =>
  c.map(({ ext, permissions }) => ({ extension: ext, permissions: permissions ?? ext.permissions ?? [], builtin: false }));

describe("Host", () => {
  it("builds extension shelves from sources and lets actions change them", async () => {
    await run((host) =>
      Effect.gen(function* () {
        yield* host.install(candidates({ ext: counter }));
        yield* host.reload;
        expect(shelfIds()).toEqual(["apps"]); // counter shelf is empty, so hidden
        yield* host.runAction("test.counter/press", { by: 2 });
        expect(shelfIds()).toEqual(["apps", "counter"]);
        yield* host.runAction("press", { by: "nope" }); // rejected by the schema, logged
        store.set("/focus/shelf", "counter");
        expect(focusedItem()?.title).toBe("#0");
        yield* host.runAction("kasetka/step", { delta: 1 });
        expect(focusedItem()?.title).toBe("#1");
        yield* host.runAction("kasetka/step", { delta: 1 }); // wraps around to the first
        expect(focusedItem()?.title).toBe("#0");
        yield* host.runAction("kasetka/step", { delta: -1 }); // and back to the last
        expect(focusedItem()?.title).toBe("#1");
        expect(store.get("/library/current/index")).toBe(1);
        store.set("/focus/index", 0); // a tap on the first item
        expect(focusedItem()?.title).toBe("#0");
        expect(store.get("/library/current/index")).toBe(0);
      }),
    );
  });

  it("does not give an extension capabilities it was not granted", async () => {
    intents.length = 0;
    await run((host) =>
      Effect.gen(function* () {
        yield* host.install(candidates({ ext: sneaky, permissions: [] }));
        yield* host.reload;
        expect(shelfIds()).not.toContain("sneaky");
        yield* host.launch({ kind: "custom", type: "test.count", id: "0", title: "x" });
        expect(intents).toEqual([]);
      }),
    );
  });

  it("applies artwork, builds the menu, and keeps downloads inside the allowed folders", async () => {
    const downloads: string[] = [];
    const menus: string[] = [];
    const art = defineExtension({
      id: "test.art",
      name: "Art",
      permissions: ["net", "library"],
      itemMenu: { entries: (item) => Effect.succeed([{ title: `Inspect ${item.title}`, action: "test.art/grab" }]) },
      shelves: [
        { id: "hidden", title: "Hidden", bar: false, items: [{ kind: "custom", type: "t", id: "1", title: "One", platform: "p" }] },
      ],
      artwork: { all: { description: "", resolve: (items) => Effect.succeed(Object.fromEntries(items.map((i) => [itemId(i), "cover.png"]))) } },
      menu: [{ section: "Tools", title: "Do it", action: "test.art/grab" }],
      actions: {
        grab: action({
          params: z.object({ dest: z.string() }),
          description: "",
          run: ({ dest }) => Effect.gen(function* () { downloads.push(yield* (yield* Net).download("https://x/y.png", dest)); }),
        }),
        options: action({
          params: z.object({}),
          description: "",
          run: () =>
            Effect.gen(function* () {
              const library = yield* Library;
              const item = Option.getOrThrow(yield* library.focused);
              menus.push(...(yield* library.itemMenu(item)).map((s) => `${s.title}: ${s.entries.map((e) => e.title).join(", ")}`));
            }),
        }),
      },
    });
    const netLayer = Host.layer.pipe(
      Layer.provideMerge(DeviceConfig.layer),
      Layer.provideMerge(NativeBridge.layerTest({ download: (_u, dest, id) => setTimeout(() => window.kasetka?.onNet?.(id, true, `kasetka/${dest}`)) })),
    );
    Object.assign(globalThis, { window: globalThis });
    await Effect.runPromise(
      Effect.gen(function* () {
        const host = yield* Host;
        yield* host.install(candidates({ ext: art }));
        yield* host.reload;
        // A shelf kept out of the bar is reachable from the menu instead.
        expect((store.get("/library/bar") as Array<{ id: string }>).map((s) => s.id)).not.toContain("hidden");
        const menu = store.get("/menu/sections") as Array<{ title: string; entries: Array<{ title: string }> }>;
        expect(menu.map((m) => m.title)).toEqual(["Library", "Tools", "Device"]);
        // Not a system app here: open apps fall back to what kasetka started.
        expect(menu[2].entries.map((e) => e.title)).toEqual(["Regular app", "Open apps: what kasetka started", "In-game menu (AYA)"]);
        expect(menu[0].entries.map((e) => e.title)).toContain("Hidden");
        yield* host.runAction("kasetka/openShelf", { id: "hidden" });
        expect(store.get("/library/current/item")).toMatchObject({ label: "One", platform: "p", cover: "cover.png" });
        yield* host.runAction("test.art/grab", { dest: "covers/p/one.png" });
        yield* host.runAction("test.art/grab", { dest: "extensions/evil/index.js" });
        yield* host.runAction("test.art/grab", { dest: "covers/../library.json" });
        yield* host.runAction("test.art/grab", { dest: "/ROMs/gb/game.gb" }); // shared storage needs "files" too
        expect(downloads).toEqual(["kasetka/covers/p/one.png"]);
        yield* host.runAction("test.art/options", {});
        expect(menus).toEqual([": Play", "Art: Inspect One"]);
      }).pipe(Effect.provide(netLayer)),
    );
  });

  it("a shelf's own screen opens with the shelf, stays under whatever opens over it, and closes with another shelf", async () => {
    const spec = { root: "x", elements: { x: { type: "Screen", props: {}, children: [] } } };
    const shop = defineExtension({
      id: "test.shop",
      name: "Shop",
      screens: { front: spec, sheet: spec },
      shelves: [
        { id: "shop", title: "Shop", screen: "test.shop/front", items: [{ kind: "custom", type: "t", id: "s", title: "S" }] },
        { id: "plain", title: "Plain", items: [{ kind: "custom", type: "t", id: "p", title: "P" }] },
      ],
      actions: { sheet: action({ params: z.object({}), description: "", run: () => Effect.flatMap(Shell, (s) => s.open("test.shop/sheet")) }) },
      permissions: ["shell"],
    });
    const nav = () => store.get("/nav") as { stack: string[]; overlay: boolean };
    await run((host) =>
      Effect.gen(function* () {
        yield* host.install(candidates({ ext: shop }));
        yield* host.reload;
        yield* host.runAction("kasetka/openShelf", { id: "shop" });
        expect(nav()).toMatchObject({ stack: ["test.shop/front"], overlay: false });
        yield* host.runAction("test.shop/sheet", {});
        expect(nav()).toMatchObject({ stack: ["test.shop/front", "test.shop/sheet"], overlay: true });
        yield* host.runAction("kasetka/back", {});
        yield* host.runAction("kasetka/back", {}); // never closes the shelf's own screen
        expect(nav().stack).toEqual(["test.shop/front"]);
        yield* host.runAction("kasetka/openShelf", { id: "plain" });
        expect(nav().stack).toEqual([]);
      }),
    );
  });
});
