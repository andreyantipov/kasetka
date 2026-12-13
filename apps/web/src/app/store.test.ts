import { Effect, Layer } from "effect";
import { describe, expect, it } from "vitest";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { NativeBridge } from "../shared/native/NativeBridge";
import { type Candidate, Host } from "../host/Host";
import { focusedItem, store } from "../host/view";
import android from "../extensions/core-android";
import coreUi from "../extensions/core-ui";
import storeExt from "../extensions/core-store";
import type { Front, Game } from "../extensions/core-store/catalog";
import { freshUi, type Ui } from "../extensions/core-store/model";

/**
 * The Store end to end: the real host with core.store and core.android, a scripted device (store.json, the store's
 * API, downloads, Android's installer) — every button as kasetka sends it (core.store/pad, the screen's bindings).
 */

const memory = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) },
});

const game = (id: string, title: string, genres: string[]): Game => ({
  id, title, author: "kasetka team", year: 2026, platform: "android", genres, summary: `${title}.`, license: "Free", licenseUrl: null,
  homepage: null, fileName: `${id}.apk`, package: `app.test.${id}`, size: 1, sha256: null, cover: `v1/covers/${id}`, file: `v1/games/${id}/file`, added: "2026-12-13",
});
const games = [game("misha", "Misha", ["platformer", "action"]), game("iskra", "Iskra", ["platformer"])];
const front: Front = {
  version: 1,
  featured: "misha",
  genres: [{ id: "action", title: "Action", count: 1 }, { id: "platformer", title: "Platformer", count: 2 }],
  rows: [{ id: "new", title: "New", games: ["iskra", "misha"] }],
  games,
};

/** The device: what is installed, what the store answers, and what kasetka asked of it. */
const device = {
  online: true,
  installed: new Set<string>(["org.chess"]),
  downloads: [] as string[],
  installs: [] as string[],
  uninstalls: [] as string[],
  launched: [] as string[],
  intents: [] as string[],
};
const answer = (id: string, ok: boolean, payload: string) => setTimeout(() => window.kasetka?.onNet?.(id, ok, payload));

const layer = Host.layer.pipe(
  Layer.provideMerge(DeviceConfig.layer),
  Layer.provideMerge(
    NativeBridge.layerTest({
      listApps: () => JSON.stringify([...device.installed].map((p) => ({ package: p, label: p, category: "game", system: false, icon: "" }))),
      launchApp: (pkg) => (device.launched.push(pkg), true),
      launchIntent: (json) => (device.intents.push(json), true),
      readConfig: (name) =>
        name === "store.json"
          ? JSON.stringify({ api: "https://store.test/" })
          : name === "library.json"
            ? JSON.stringify({ version: 1, shelves: [{ id: "games", title: "Games", apps: { rest: true } }] })
            : null,
      httpGet: (url, id) => answer(id, device.online && url === "https://store.test/v1/front", JSON.stringify(front)),
      download: (url, dest, id) => (device.downloads.push(`${url} -> ${dest}`), answer(id, true, `kasetka/${dest}`)),
      installApk: (path, id) => {
        device.installs.push(path);
        const pkg = `app.test.${path.split("/").pop()!.replace(/\.apk$/, "")}`;
        device.installed.add(pkg);
        answer(id, true, pkg);
      },
      uninstallApp: (pkg, id) => (device.uninstalls.push(pkg), device.installed.delete(pkg), answer(id, true, pkg)),
    }),
  ),
);

const builtin = (extension: Candidate["extension"]): Candidate => ({ extension, permissions: extension.permissions ?? [], builtin: true });

/** Runs a test against a host with the store open. */
const withStore = (f: (press: (b: string) => Effect.Effect<void>, host: Host["Service"]) => Effect.Effect<void>) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const host = yield* Host;
      yield* host.install([builtin(coreUi), builtin(android), builtin(storeExt)]);
      yield* host.reload;
      yield* host.runAction("kasetka/openShelf", { id: "store" });
      yield* f((button) => host.runAction("core.store/pad", { button }), host);
    }).pipe(Effect.provide(layer)),
  );

const S = "/ext/core.store";
const ui = (): Ui => ({ ...freshUi, ...(store.get(`${S}/ui`) as Partial<Ui> | undefined) });
const shelf = () => store.get("/focus/shelf");
/** The front's focus on the featured game, as a fresh store has it. */
const reset = Effect.sync(() => store.set(`${S}/ui`, undefined));

describe("Store", () => {
  it("loads the front page from store.json's API", async () => {
    await withStore(() =>
      Effect.sync(() => {
        expect(store.get(`${S}/status`)).toEqual({ state: "ok" });
        expect((store.get(`${S}/front`) as Front).featured).toBe("misha");
        expect(shelf()).toBe("store");
      }),
    );
  });

  it("B on the front page stays in the store; B in a genre goes back to every game", async () => {
    await withStore((press) =>
      Effect.gen(function* () {
        yield* reset;
        yield* press("b");
        expect(shelf()).toBe("store");
        expect(ui().view).toBe("front");
        yield* press("r1");
        expect(ui().genre).toBe("action");
        yield* press("b");
        expect(ui().genre).toBeNull();
        expect(shelf()).toBe("store");
      }),
    );
  });

  it("L1/R1 tapped step genres; held they switch tabs (the screen's bindings)", async () => {
    const on = storeExt.screens!.front.elements.screen.on as Record<string, { action: string }>;
    expect(on.l1.action).toBe("core.store/pad");
    expect(on.r1.action).toBe("core.store/pad");
    expect(on.l1Hold.action).toBe("kasetka/stepShelf");
    expect(on.r1Hold.action).toBe("kasetka/stepShelf");
    await withStore((press) =>
      Effect.gen(function* () {
        yield* reset;
        yield* press("r1");
        yield* press("r1");
        expect(ui().genre).toBe("platformer");
        yield* press("r1");
        expect(ui().genre).toBeNull();
        yield* press("l1");
        expect(ui().genre).toBe("platformer");
        expect(shelf()).toBe("store");
      }),
    );
  });

  it("a game's page: Get installs the APK; then Play, Show in Games and Delete (asked twice)", async () => {
    await withStore((press, host) =>
      Effect.gen(function* () {
        yield* reset;
        yield* press("a"); // the featured game
        expect(ui()).toMatchObject({ view: "game", game: "misha" });
        // L1/R1 tapped on a game's page do nothing (held, they would switch tabs).
        yield* press("r1");
        expect(ui()).toMatchObject({ view: "game", genre: null });

        yield* press("a"); // Get
        expect(device.downloads).toEqual(["https://store.test/v1/games/misha/file -> data/core.store/apk/misha.apk"]);
        expect(device.installs).toEqual(["kasetka/data/core.store/apk/misha.apk"]);
        expect(store.get(`${S}/owned`)).toMatchObject({ apps: expect.arrayContaining(["app.test.misha"]) });
        expect(store.get(`${S}/downloading`)).toBeNull();

        yield* press("a"); // Play
        expect(device.launched).toEqual(["app.test.misha"]);

        yield* press("right"); // Show in Games
        yield* press("a");
        expect(shelf()).toBe("games");
        expect(focusedItem()).toMatchObject({ kind: "app", package: "app.test.misha" });

        yield* host.runAction("kasetka/openShelf", { id: "store" });
        yield* press("right"); // Delete: opens the dialog, Cancel focused
        yield* press("a");
        expect(ui()).toMatchObject({ confirm: true, confirmAt: 0 });
        yield* press("a"); // Cancel
        expect(ui()).toMatchObject({ view: "game", confirm: false });
        yield* press("a");
        yield* press("right");
        yield* press("b"); // B cancels too, whatever is focused
        expect(ui()).toMatchObject({ view: "game", confirm: false });
        expect(device.uninstalls).toEqual([]);
        yield* press("a");
        yield* press("right"); // Delete in the dialog
        expect(ui().confirmAt).toBe(1);
        yield* press("a");
        expect(device.uninstalls).toEqual(["app.test.misha"]);
        expect(store.get(`${S}/owned`)).toMatchObject({ apps: ["org.chess"] });
        expect(ui()).toMatchObject({ view: "game", action: 0, confirm: false });

        yield* press("b");
        expect(ui().view).toBe("front");
        expect(shelf()).toBe("store");
      }),
    );
  });

  it("in the store every button stays in the store (only L1/R1 held leave it)", async () => {
    const buttons = ["up", "down", "left", "right", "b", "x", "y", "start", "l1", "r1"];
    await withStore((press, host) =>
      Effect.gen(function* () {
        const views: Array<Partial<Ui>> = [
          { view: "front" },
          { view: "front", genre: "platformer", row: 1 },
          { view: "game", game: "iskra", from: "front" },
          { view: "search", query: "is" },
        ];
        for (const start of views)
          for (const b of buttons) {
            store.set(`${S}/ui`, { ...freshUi, ...start });
            yield* press(b);
            expect([start.view, b, shelf()]).toEqual([start.view, b, "store"]);
          }
        // Held, L1/R1 switch tabs (what the screen binds them to).
        yield* host.runAction("kasetka/stepShelf", { delta: 1 });
        expect(shelf()).not.toBe("store");
      }),
    );
  });

  it("Delete from a game's options in Games: kasetka's own dialog, never Android's", async () => {
    await withStore((_, host) =>
      Effect.gen(function* () {
        device.installed.add("app.test.iskra");
        yield* host.reload;
        const nav = () => (store.get("/nav") as { stack: string[] }).stack;
        const confirm = (button: string) => host.runAction(...((
          { left: ["core.ui/confirmMove", { to: 0 }], right: ["core.ui/confirmMove", { to: 1 }], a: ["core.ui/confirmPick", {}], b: ["core.ui/confirmClose", {}] } as const
        )[button as "a"] as [string, Record<string, unknown>]));
        const ask = host.runAction("core.android/uninstall", { package: "app.test.iskra", title: "Iskra" });
        yield* ask;
        expect(nav()).toContain("core.ui/confirm");
        expect(store.get("/ext/core.ui/confirm")).toMatchObject({ title: "Delete Iskra?", confirm: "Delete" });
        expect(store.get("/ext/core.ui/confirmIndex")).toBe(0);
        yield* confirm("a"); // Cancel is focused first
        expect(nav()).not.toContain("core.ui/confirm");
        yield* ask;
        yield* confirm("right");
        yield* confirm("b"); // B cancels whatever is focused
        expect(device.uninstalls).not.toContain("app.test.iskra");
        yield* ask;
        yield* confirm("right");
        yield* confirm("a");
        expect(nav()).not.toContain("core.ui/confirm");
        expect(device.uninstalls).toContain("app.test.iskra");
        expect(device.intents.filter((i) => i.includes("DELETE"))).toEqual([]);
      }),
    );
  });

  it("search: X and kasetka/search search the open shelf — the store with its own search, Games through core.ui/search", async () => {
    await withStore((press, host) =>
      Effect.gen(function* () {
        const nav = () => (store.get("/nav") as { stack: string[] }).stack;
        // The store searches itself.
        yield* reset;
        yield* host.runAction("kasetka/search", {});
        expect(ui().view).toBe("search");
        yield* press("b");
        yield* press("x");
        expect(ui().view).toBe("search");
        expect(shelf()).toBe("store");
        // Games: the keyboard over the shelf, which filters by title as you type.
        device.installed.add("app.test.iskra");
        yield* host.reload;
        yield* host.runAction("kasetka/openShelf", { id: "games" });
        const titles = () => (store.get("/library/current/items") as Array<{ label: string }>).map((i) => i.label);
        expect(titles()).toEqual(expect.arrayContaining(["org.chess", "app.test.iskra"]));
        yield* host.runAction("kasetka/search", {});
        expect(nav()).toContain("core.ui/search");
        yield* host.runAction("kasetka/setQuery", { text: "CHE" });
        expect(titles()).toEqual(["org.chess"]);
        expect(store.get("/library/current/query")).toBe("CHE");
        yield* host.runAction("core.ui/searchPad", { button: "b" });
        yield* host.runAction("kasetka/search", {}); // opens on the shelf's search
        yield* host.runAction("core.ui/searchPad", { button: "x" }); // deletes a letter: "CH"
        expect(store.get("/library/current/query")).toBe("CH");
        yield* host.runAction("core.ui/searchPad", { button: "b" }); // closes; the search stays
        expect(nav()).not.toContain("core.ui/search");
        expect(titles()).toEqual(["org.chess"]);
        yield* host.runAction("kasetka/setQuery", { text: "" });
        expect(titles().length).toBeGreaterThan(1);
        // Up from the first filter focuses the Search chip, as in the store: A searches, down goes back to the items.
        yield* host.runAction("kasetka/stepFilter", { delta: -1, searchAbove: true });
        expect(store.get("/focus/search")).toBe(true);
        expect(nav()).not.toContain("core.ui/search");
        const launched = device.launched.length;
        expect(store.get("/nav/menu")).toBe(false);
        yield* host.runAction("kasetka/launch", {});
        expect(nav()).toContain("core.ui/search");
        expect(store.get("/nav/menu")).toBe(false); // the logo stays unlit: this is not the menu
        yield* host.runAction("core.ui/searchPad", { button: "start" });
        yield* host.runAction("kasetka/stepFilter", { delta: 1, searchAbove: true });
        expect(store.get("/focus/search")).toBe(false);
        expect(device.launched.length).toBe(launched); // A searched, it did not start the game
      }),
    );
  });

  it("offline: says so, and A tries again", async () => {
    device.online = false;
    await withStore((press) =>
      Effect.gen(function* () {
        expect(store.get(`${S}/status`)).toMatchObject({ state: "offline" });
        device.online = true;
        yield* press("a");
        expect(store.get(`${S}/status`)).toEqual({ state: "ok" });
      }),
    );
  });
});
