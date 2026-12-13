import { itemId } from "@kasetka/schema";
import { action, Apps, Config, defineExtension, FRESH_KEY, type Item, keyAt, Keyboard, keyMoved, Library, Net, Shell, State, typed } from "@kasetka/sdk";
import { Effect, Option } from "effect";
import { z } from "zod";
import { apiRoot, apiUrl, type Front, front as frontSchema, type Game, type Results, results as resultsSchema } from "./catalog";
import { focusedEntry, freshUi, gameById, moveFront, type Owned, ownedAs, pageActions, rowsOf, stepGenre, type Ui, withGenre } from "./model";
import { Storefront } from "./widgets";

/**
 * The Store tab: a store of games, like a console's — a front page (featured, new, a row per genre), genres to narrow
 * it, search, and a page per game. Get downloads a ROM into its console's folder (core.roms/install) or installs an
 * Android game's APK; then the page offers Play, Show in Games and Delete. The store's address is the device's own
 * setting, /sdcard/kasetka/store.json ({ "api": "https://…/" }); nothing about a particular store is built in.
 */
const S = "/ext/core.store";
const read = <T>(key: string) => Effect.flatMap(State, (s) => s.read<T>(`${S}/${key}`));
const write = (key: string, value: unknown) => Effect.flatMap(State, (s) => s.write(key, value));
const readUi = Effect.map(read<Ui>("ui"), (ui) => ({ ...freshUi, ...(ui ?? {}) }));
const setUi = (ui: Ui) => write("ui", ui);

/** GET and parse; a failure is logged with why (the native side logs the HTTP status or the exception). */
const fetchJson = (url: string) =>
  Effect.gen(function* () {
    const body = yield* (yield* Net).get(url).pipe(Effect.option);
    if (Option.isNone(body)) {
      yield* Effect.logWarning(`store: no answer from ${url}${navigator.onLine ? "" : " (the WebView says it is offline)"}`);
      return Option.none<unknown>();
    }
    try {
      return Option.some<unknown>(JSON.parse(body.value));
    } catch {
      yield* Effect.logWarning(`store: not JSON from ${url}: ${body.value.slice(0, 120)}`);
      return Option.none<unknown>();
    }
  });

/** What is on the device (ROM files by name, app packages), to tell which games are there. */
const refreshOwned = Effect.gen(function* () {
  const roms: Record<string, string> = {};
  for (const s of yield* (yield* Library).shelves)
    for (const i of s.items)
      if (i.kind === "rom") {
        const name = i.path.split("/").pop()!.toLowerCase();
        roms[name] ??= i.path;
        roms[name.replace(/\.[^.]+$/, "")] ??= i.path; // and without the extension, to match a game by its title
      }
  const apps = (yield* (yield* Apps).list).map((a) => a.package);
  yield* write("owned", { roms, apps } satisfies Owned);
});

/** Reads store.json and the front page; the screen shows what went wrong, if anything. */
const loadFront = Effect.gen(function* () {
  const config = Option.getOrUndefined(yield* (yield* Config).read<{ api?: string; catalog?: string }>("store.json"));
  const api = apiRoot(config);
  if (!api) return yield* write("status", { state: "setup", text: "Put the store's address in /sdcard/kasetka/store.json" });
  yield* write("api", api);
  if (!(yield* read<Front>("front"))) yield* write("status", { state: "loading" });
  const json = yield* fetchJson(apiUrl(api, "v1/front"));
  if (Option.isNone(json)) return yield* write("status", { state: "offline", text: "Could not reach the store; A to try again" });
  const parsed = frontSchema.safeParse(json.value);
  if (!parsed.success) return yield* write("status", { state: "unknown", text: "The store is newer than this kasetka" });
  yield* write("front", parsed.data);
  yield* write("status", { state: "ok" });
  yield* refreshOwned;
});

/** Searches as the query changes; an answer for an older query is dropped. */
const runSearch = (query: string) =>
  Effect.gen(function* () {
    const api = yield* read<string>("api");
    if (!api) return;
    if (!query.trim()) return yield* write("results", { query, genre: null, games: [] } satisfies Results);
    const json = yield* fetchJson(apiUrl(api, `v1/search?q=${encodeURIComponent(query)}`));
    const parsed = Option.isSome(json) ? resultsSchema.safeParse(json.value) : null;
    if (!parsed?.success) return;
    if ((yield* readUi).query === query) yield* write("results", parsed.data);
  });

const openGame = (ui: Ui, id: string, from: Ui["from"]) =>
  Effect.gen(function* () {
    yield* setUi({ ...ui, view: "game", game: id, from, action: 0, confirm: false });
    yield* refreshOwned;
  });

const notify = (title: string, text: string, tone: "info" | "warn" = "info") =>
  Effect.flatMap(Shell, (s) => s.notify({ tone, icon: tone === "info" ? "✓" : "!", title, text }));

/** Get: a ROM into its console's folder; an Android game's APK installed (Android asks to confirm). */
const get = (g: Game, api: string) =>
  Effect.gen(function* () {
    yield* write("downloading", g.id);
    yield* fetchGame(g, api).pipe(Effect.ensuring(write("downloading", null)));
    yield* refreshOwned;
  });

const fetchGame = (g: Game, api: string) =>
  Effect.gen(function* () {
    if (g.package) {
      const saved = yield* (yield* Net).download(apiUrl(api, g.file), `data/core.store/apk/${g.id}.apk`).pipe(Effect.option);
      if (Option.isNone(saved)) yield* notify(g.title, "Download failed", "warn");
      else {
        const installed = yield* (yield* Apps).install(saved.value).pipe(Effect.option);
        yield* (yield* Library).reload;
        yield* Option.isSome(installed) ? notify(g.title, "Installed") : notify(g.title, "Not installed", "warn");
      }
    } else {
      yield* (yield* Shell).run("core.roms/install", { platform: g.platform, url: apiUrl(api, g.file), fileName: g.fileName, title: g.title });
    }
  });

/** The library item a game is on the device as, and the bar shelf showing it (Games first). */
const itemFor = (g: Game) =>
  Effect.gen(function* () {
    const at = ownedAs(yield* read<Owned>("owned"), g);
    if (!at) return undefined;
    const shelves = yield* (yield* Library).shelves;
    const id = at.kind === "app" ? `app:${at.package}` : `rom:${at.path}`;
    const holding = shelves.filter((s) => s.items.some((i) => itemId(i) === id));
    const shelf = holding.find((s) => s.id === "games") ?? holding.find((s) => s.bar !== false) ?? holding[0];
    const item: Item | undefined = shelf?.items.find((i) => itemId(i) === id) ?? (at.kind === "app" ? { kind: "app", package: at.package, title: g.title } : undefined);
    return item ? { at, id, item, shelf: shelf?.id } : undefined;
  });

/** A on a game's page: the focused button. */
const pageAction = (ui: Ui) =>
  Effect.gen(function* () {
    const front = yield* read<Front>("front");
    const results = yield* read<Results>("results");
    const g = gameById(front, results?.games ?? [], ui.game);
    const api = yield* read<string>("api");
    if (!g || !api || (yield* read<string>("downloading"))) return;
    const found = yield* itemFor(g);
    const actions = pageActions(!!found);
    const what = actions[Math.min(ui.action, actions.length - 1)];
    if (what === "get") return yield* get(g, api);
    if (!found) return;
    if (what === "play") return yield* (yield* Library).launch(found.item);
    if (what === "show") return found.shelf ? yield* (yield* Shell).run("kasetka/openShelf", { id: found.shelf, item: found.id }) : undefined;
    // Delete opens the dialog (focus on Cancel); its Delete button deletes.
    if (!ui.confirm) return yield* setUi({ ...ui, confirm: true, confirmAt: 0 });
    if (ui.confirmAt !== 1) return yield* setUi({ ...ui, confirm: false });
    yield* setUi({ ...ui, confirm: false, confirmAt: 0, action: 0 });
    if (found.at.kind === "rom") yield* (yield* Shell).run("core.roms/remove", { path: found.at.path, title: g.title });
    else {
      const gone = yield* (yield* Apps).uninstall(found.at.package).pipe(Effect.option);
      yield* (yield* Library).reload;
      if (Option.isSome(gone)) yield* notify(g.title, "Deleted");
    }
    yield* refreshOwned;
  });

const typeKey = (ui: Ui) =>
  Effect.gen(function* () {
    const key = keyAt(ui.key);
    let { query, key: k } = ui;
    if (key === "{shift}") k = { ...k, shift: !k.shift };
    else if (key === "{sym}") k = { ...k, symbols: !k.symbols, shift: false };
    else if (key === "{del}") query = query.slice(0, -1);
    else if (key === "{space}") query = `${query} `;
    else if (key === "{done}") return yield* showResults(ui);
    else {
      query += typed(key, k.shift);
      if (k.shift) k = { ...k, shift: false };
    }
    yield* setUi({ ...ui, query, key: k });
    if (query !== ui.query) yield* runSearch(query);
  });

const showResults = (ui: Ui) =>
  Effect.gen(function* () {
    const results = yield* read<Results>("results");
    if (results?.query === ui.query && results.games.length) yield* setUi({ ...ui, onResults: true, result: Math.min(ui.result, results.games.length - 1) });
  });

const button = z.enum(["up", "down", "left", "right", "a", "b", "x", "y", "start", "l1", "r1"]);
const DIR: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Every button on the store screen, by view. */
const pad = (b: z.infer<typeof button>) =>
  Effect.gen(function* () {
    // Not loaded (offline, or no store.json yet): A tries again.
    if ((yield* read<{ state: string }>("status"))?.state !== "ok") return b === "a" ? yield* loadFront : undefined;
    const ui = yield* readUi;
    const front = yield* read<Front>("front");
    const dir = DIR[b];
    if (ui.view === "game" && ui.confirm) {
      // The Delete dialog has the buttons to itself: left/right between Cancel and Delete, A picks, B cancels.
      if (b === "left" || b === "right") return yield* setUi({ ...ui, confirmAt: b === "right" ? 1 : 0 });
      if (b === "a") return yield* pageAction(ui);
      if (b === "b") return yield* setUi({ ...ui, confirm: false });
      return;
    }
    if (ui.view === "game") {
      if (b === "a") return yield* pageAction(ui);
      if (b === "left" || b === "right") {
        const g = gameById(front, (yield* read<Results>("results"))?.games ?? [], ui.game);
        const n = pageActions(!!g && !!ownedAs(yield* read<Owned>("owned"), g)).length;
        return yield* setUi({ ...ui, action: Math.max(0, Math.min(n - 1, ui.action + dir[0])) });
      }
      if (b === "b") return yield* setUi({ ...ui, view: ui.from });
      return;
    }
    // A tap of L1/R1 changes genre on the front page; held, they switch tabs (the screen's l1Hold/r1Hold).
    if (b === "l1" || b === "r1") return ui.view === "front" ? yield* setUi(stepGenre(ui, front, b === "l1" ? -1 : 1)) : undefined;
    if (ui.view === "search") {
      const results = yield* read<Results>("results");
      const found = results?.query === ui.query ? results.games : [];
      if (ui.onResults) {
        if (b === "left" || b === "right") return yield* setUi({ ...ui, result: Math.max(0, Math.min(found.length - 1, ui.result + dir[0])) });
        if (b === "down" || b === "b") return yield* setUi({ ...ui, onResults: false });
        if (b === "a" && found[ui.result]) return yield* openGame(ui, found[ui.result].id, "search");
        return;
      }
      if (b === "up" && ui.key.row === 0 && found.length) return yield* setUi({ ...ui, onResults: true });
      if (dir) return yield* setUi({ ...ui, key: keyMoved(ui.key, dir[1], dir[0]) });
      if (b === "a") return yield* typeKey(ui);
      if (b === "x") {
        const query = ui.query.slice(0, -1);
        yield* setUi({ ...ui, query });
        return yield* runSearch(query);
      }
      if (b === "y") return yield* setUi({ ...ui, key: { ...ui.key, shift: !ui.key.shift } });
      if (b === "start") return yield* showResults(ui);
      if (b === "b") return yield* setUi({ ...ui, view: "front" });
      return;
    }
    // X searches, from anywhere on the front page (the same button as on home).
    if (b === "x") return yield* setUi({ ...ui, view: "search", onResults: false, key: FRESH_KEY });
    const rows = rowsOf(front, ui.genre);
    if (dir) return yield* setUi(moveFront(ui, rows, dir[0], dir[1]));
    // B leaves a genre; on the front page itself there is nothing to go back to (tabs are L1/R1 held).
    if (b === "b") return ui.genre ? yield* setUi(withGenre(ui, null, front)) : undefined;
    if (b !== "a") return;
    const at = focusedEntry(ui, rows);
    if (!at) return;
    if (at.row.kind !== "strip") return yield* openGame(ui, at.entry, "front");
    if (at.entry === "search") return yield* setUi({ ...ui, view: "search", onResults: false, key: FRESH_KEY });
    yield* setUi(withGenre(ui, at.entry === "all" ? null : at.entry, front));
  });

const run = (name: string, params: Record<string, unknown> = {}) => ({ action: name, params });
const press = (b: string) => run("core.store/pad", { button: b });

/** The one item the Store shelf holds; the shelf's screen draws the store. */
const storeItem: Item = { kind: "custom", type: "store-front", id: "front", title: "Store", platform: "store" };

export default defineExtension({
  id: "core.store",
  name: "Store",
  permissions: ["net", "config", "shell", "library", "apps"],
  widgets: { Storefront, Keyboard },
  screens: {
    front: {
      root: "screen",
      elements: {
        screen: {
          type: "Screen",
          props: { direction: "column", gap: null, padding: null },
          children: ["store", "menubar"],
          on: {
            up: press("up"),
            down: press("down"),
            left: press("left"),
            right: press("right"),
            a: press("a"),
            b: press("b"),
            x: press("x"),
            y: press("y"),
            start: press("start"),
            select: run("core.store/refresh"),
            l1: press("l1"),
            r1: press("r1"),
            l1Hold: run("kasetka/stepShelf", { delta: -1 }),
            r1Hold: run("kasetka/stepShelf", { delta: 1 }),
            l2: run("kasetka/stepShelf", { delta: -1 }),
            r2: run("kasetka/stepShelf", { delta: 1 }),
            swipeUp: run("kasetka/stepShelf", { delta: 1 }),
            swipeDown: run("kasetka/stepShelf", { delta: -1 }),
          },
        },
        store: {
          type: "Storefront",
          props: {
            status: { $state: `${S}/status` },
            front: { $state: `${S}/front` },
            ui: { $bindState: `${S}/ui` },
            results: { $state: `${S}/results` },
            owned: { $state: `${S}/owned` },
            downloading: { $state: `${S}/downloading` },
            api: { $state: `${S}/api` },
            platforms: { $state: "/library/platforms" },
          },
          on: { press: press("a") },
        },
        menubar: {
          type: "MenuBar",
          props: { shelves: { $state: "/library/bar" }, value: { $bindState: "/focus/shelf" }, label: "Shelves", prevButton: null, nextButton: null, menuOpen: { $state: "/nav/overlay" } },
          children: ["battery", "clock"],
          on: { menu: run("kasetka/open", { screen: "core.ui/menu" }) },
        },
        clock: { type: "Clock", props: { tone: "plain", hour12: false, date: false } },
        battery: { type: "Battery", props: { tone: "plain", battery: { $state: "/battery" } } },
      },
    },
  },
  shelves: [{ id: "store", title: "Store", screen: "core.store/front", source: { from: "core.store/front" } }],
  sources: {
    front: {
      description: "Loads the store's front page (from the address in store.json) for the Store screen; the shelf holds one item.",
      run: () => Effect.as(loadFront, [storeItem]),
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
    "store-front": { description: "The Store shelf's only item; its screen is the store.", launch: () => Effect.void },
  },
  actions: {
    pad: action({ params: z.object({ button }), description: "A button on the store screen.", run: ({ button: b }) => pad(b) }),
    refresh: action({ params: z.object({}), description: "Load the store's front page again.", run: () => loadFront }),
    search: action({
      params: z.object({}),
      description: "Search the store (kasetka/search on the Store shelf): the keyboard, with results as you type.",
      run: () => Effect.flatMap(readUi, (ui) => setUi({ ...ui, view: "search", onResults: false, key: FRESH_KEY })),
    }),
  },
});
