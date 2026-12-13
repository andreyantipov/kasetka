import type { Item, Library as LibraryFile, UiConfig } from "@kasetka/schema";
import { itemId, launcherKey } from "@kasetka/schema";
import {
  action,
  Apps,
  Config,
  defineExtension,
  type Extension,
  Files,
  Launch,
  Library,
  type MenuSection,
  paths,
  Net,
  NetError,
  type Permission,
  permissions as allPermissions,
  type Platform,
  Radios,
  Shell,
  State,
  Storage,
} from "@kasetka/sdk";
import { Context, Effect, Layer, Option, Ref } from "effect";
import { z } from "zod";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { radios } from "./radios";
import { MEDIA_BASE, NativeBridge } from "../shared/native/NativeBridge";
import defaultLibrary from "./library.json";
import { buildShelves, sourcesOf } from "./shelves";
import { stepWithFeedback } from "./stepping";
import * as view from "./view";

/** An extension as installed: what it may use is fixed here, by the shell. */
export interface Installed {
  extension: Extension;
  permissions: ReadonlySet<Permission>;
  builtin: boolean;
  /** Its capabilities: only the permitted services, plus Storage and State scoped to it. */
  context: Context.Context<never>;
}

export interface Candidate {
  extension: Extension;
  /** For third-party extensions, the manifest's list; built-ins get what they declare. */
  permissions: ReadonlyArray<Permission>;
  builtin: boolean;
}

export const isPermission = (p: string): p is Permission => (allPermissions as ReadonlyArray<string>).includes(p);

/** Id of the kernel's own actions ("kasetka/step", …): navigation primitives every layout binds to. */
export const KERNEL = "kasetka";
const HOME_KEY = "kasetka:kernel:home";

const mediaUrl = (path: string) => MEDIA_BASE + path.split("/").map(encodeURIComponent).join("/");

/**
 * The kernel: installs extensions, gives each its capabilities, composes their contributions into the library
 * (shelves, platforms, covers), runs actions and launches, and keeps the screen stack. No look and no features
 * of its own: those are extensions.
 */
export class Host extends Context.Service<Host, {
  install(candidates: ReadonlyArray<Candidate>): Effect.Effect<void>;
  /** Installed extensions, the kernel's own first. */
  readonly installed: Effect.Effect<ReadonlyArray<Installed>>;
  /** Rebuilds the library from library.json, extension shelves, sources and artwork. */
  readonly reload: Effect.Effect<void>;
  launch(item: Item): Effect.Effect<void>;
  /** Runs an action by "<extension>/<name>" or bare name; params are validated against its schema. */
  runAction(name: string, params: unknown): Effect.Effect<void>;
  /** Every screen by "<extension>/<name>". */
  readonly screens: Effect.Effect<Readonly<Record<string, unknown>>>;
}>()("kasetka/host/Host") {
  static readonly layer = Layer.effect(
    Host,
    Effect.gen(function* () {
      const native = yield* NativeBridge;
      const config = yield* DeviceConfig;
      const installedRef = yield* Ref.make<ReadonlyArray<Installed>>([]);
      const screensRef = yield* Ref.make<Readonly<Record<string, unknown>>>({});

      // Capability implementations; the per-extension ones are built in `contextFor`.
      // Which item was last started in each app (a ROM in its emulator), so "running" can point at the game.
      const startedKey = "kasetka.started";
      const started = (): Record<string, string> => {
        try {
          return JSON.parse(localStorage.getItem(startedKey) ?? "{}");
        } catch {
          return {};
        }
      };
      const noteStart = (pkg: string) =>
        Effect.sync(() => {
          const item = view.focusedItem();
          try {
            localStorage.setItem(startedKey, JSON.stringify({ ...started(), [pkg]: item ? itemId(item) : `app:${pkg}` }));
          } catch {}
        });
      const apps = Apps.of({
        list: native.listApps,
        running: Effect.map(native.runningApps, (pkgs) => pkgs.map((pkg) => ({ package: pkg, item: started()[pkg] ?? `app:${pkg}` }))),
        stop: native.stopApp,
        install: (path) => Effect.mapError(native.installApk(path), () => new NetError({ url: path })),
        uninstall: (pkg) => Effect.mapError(native.uninstallApp(pkg), () => new NetError({ url: pkg })),
      });
      const files = Files.of({ list: native.listFiles, url: mediaUrl, remove: native.deleteFile });
      const launchCap = Launch.of({
        app: (pkg) => Effect.tap(native.launchApp(pkg), () => noteStart(pkg)),
        intent: (intent) => Effect.tap(native.launchIntent(intent), () => noteStart(intent.package)),
      });
      const configCap = Config.of({ read: config.read });
      const storageFor = (id: string) =>
        Storage.of({
          get: <T>(key: string) =>
            Effect.sync(() => {
              try {
                const raw = localStorage.getItem(`kasetka:${id}:${key}`);
                return raw == null ? Option.none<T>() : Option.some(JSON.parse(raw) as T);
              } catch {
                return Option.none<T>();
              }
            }),
          set: (key, value) => Effect.sync(() => localStorage.setItem(`kasetka:${id}:${key}`, JSON.stringify(value))),
        });
      const stateFor = (id: string) =>
        State.of({
          read: <T>(path: string) => Effect.sync(() => view.store.get(path) as T | undefined),
          write: (key, value) => Effect.sync(() => view.store.set(`/ext/${id}/${key.replace(/^\//, "")}`, value)),
        });
      const netFor = (id: string, files: boolean) =>
        Net.of({
          get: (url) => native.httpGet(url).pipe(Effect.mapError(() => new NetError({ url }))),
          download: (url, dest) => {
            const shared = dest.startsWith("/");
            const clean = dest.replace(/^\/+/, "");
            const parts = clean.split("/");
            const ok = !parts.includes("..") && (shared ? files && !["kasetka", "Android"].includes(parts[0]) : clean.startsWith("covers/") || clean.startsWith(`data/${id}/`));
            return ok ? native.download(url, shared ? `/${clean}` : clean).pipe(Effect.mapError(() => new NetError({ url }))) : Effect.fail(new NetError({ url }));
          },
        });

      /** Runs an extension's effect inside its own capability context; failures are logged, never fatal. */
      const runIn = <A>(ext: Installed, what: string, effect: Effect.Effect<A, unknown, any>, fallback: A) =>
        (effect as Effect.Effect<A, unknown, never>).pipe(
          Effect.provideContext(ext.context),
          Effect.catchCause((cause) => Effect.logError(`${ext.extension.id}: ${what} failed`, cause).pipe(Effect.as(fallback))),
          Effect.annotateLogs("extension", ext.extension.id),
        );

      const find = <K extends keyof Extension>(key: K, name: string) =>
        Effect.map(Ref.get(installedRef), (all) => {
          const slash = name.lastIndexOf("/");
          const [extId, bare] = slash >= 0 ? [name.slice(0, slash), name.slice(slash + 1)] : [null, name];
          for (const ext of all) {
            if (extId !== null && ext.extension.id !== extId) continue;
            const entry = (ext.extension[key] as Record<string, unknown> | undefined)?.[bare];
            if (entry) return Option.some({ ext, entry });
          }
          return Option.none();
        });

      const launchItem = (item: Item): Effect.Effect<void> =>
        Effect.gen(function* () {
          // Already open (a game left running in its emulator): switch back to it instead of starting it over.
          const open = (yield* apps.running).find((r) => r.item === itemId(item));
          if (open && item.kind !== "app") {
            const resumed = yield* Effect.exit(native.resumeApp(open.package));
            if (resumed._tag === "Success") return;
          }
          const found = yield* find("launchers", launcherKey(item));
          if (Option.isNone(found)) return yield* Effect.logError(`no extension launches "${launcherKey(item)}" items`);
          const { ext, entry } = found.value as { ext: Installed; entry: NonNullable<Extension["launchers"]>[string] };
          yield* runIn(ext, `launching ${item.title}`, entry.launch(item), undefined);
        });

      const platformsOf = (all: ReadonlyArray<Installed>) => {
        const out: Record<string, Platform> = {};
        for (const { extension } of all) for (const [id, p] of Object.entries(extension.platforms ?? {})) out[id] ??= p;
        return out;
      };

      const rebuildMenu = Effect.gen(function* () {
        const all = yield* Ref.get(installedRef);
        const sections: MenuSection[] = [];
        const hidden = view.allShelves().filter((s) => !s.bar);
        if (hidden.length) sections.push({ title: "Library", entries: hidden.map((s) => ({ title: s.title, action: `${KERNEL}/openShelf`, params: { id: s.id } })) });
        for (const { extension } of all) {
          for (const { section, ...entry } of extension.menu ?? []) {
            const existing = sections.find((s) => s.title === section);
            if (existing) existing.entries.push(entry);
            else sections.push({ title: section, entries: [entry] });
          }
        }
        const layouts = all.filter((e) => e.extension.screens?.home);
        if (layouts.length > 1) {
          sections.push({
            title: "Layout",
            entries: layouts.map((e) => ({ title: e.extension.name, action: `${KERNEL}/setHome`, params: { screen: `${e.extension.id}/home` } })),
          });
        }
        // What this install can do, and which extensions need more than it has.
        const device = yield* native.device;
        view.put(paths.device, device);
        const about = { action: `${KERNEL}/explain` };
        const needing = all.filter((e) => e.extension.requires?.length);
        sections.push({
          title: "Device",
          entries: [
            { title: device.system ? "System app" : "Regular app", checked: device.system, ...about, params: { what: "system" } },
            { title: device.tasks ? "Open apps: exact" : "Open apps: what kasetka started", checked: device.tasks, ...about, params: { what: "tasks" } },
            { title: "In-game menu (AYA)", checked: device.overlay, ...about, params: { what: "overlay" } },
            ...needing.map((e) => {
              const missing = (e.extension.requires ?? []).filter((f) => !device[f]);
              return { title: missing.length ? `${e.extension.name} — needs ${missing.join(", ")}` : e.extension.name, checked: missing.length === 0, ...about, params: { what: missing[0] ?? "ok" } };
            }),
          ],
        });
        view.setMenu(sections);
      });

      const reload: Effect.Effect<void> = Effect.gen(function* () {
        const all = yield* Ref.get(installedRef);
        const base = Option.getOrElse(yield* config.read<LibraryFile>("library.json"), () => defaultLibrary as LibraryFile);
        // Shelves contributed by extensions join the library unless it already has (or hides) that id.
        const known = new Set(base.shelves.map((s) => s.id));
        const extra = all.flatMap((e) => e.extension.shelves ?? []).filter((s) => !known.has(s.id));
        const library: LibraryFile = { ...base, shelves: [...base.shelves, ...extra] };

        const installedApps = yield* native.listApps;
        const sourced = yield* Effect.forEach(library.shelves, (rule) =>
          Effect.gen(function* () {
            const lists = yield* Effect.forEach(sourcesOf(rule), (ref) =>
              Effect.gen(function* () {
                const found = yield* find("sources", ref.from);
                if (Option.isNone(found)) {
                  yield* Effect.logWarning(`shelf ${rule.id}: no source "${ref.from}"`);
                  return [] as ReadonlyArray<Item>;
                }
                const { ext, entry } = found.value as { ext: Installed; entry: NonNullable<Extension["sources"]>[string] };
                return yield* runIn(ext, `source ${ref.from}`, entry.run(ref.params ?? {}), [] as ReadonlyArray<Item>);
              }),
            );
            return [rule.id, lists.flat()] as const;
          }),
        );
        let shelves = buildShelves(library, installedApps, Object.fromEntries(sourced));

        // Covers: every artwork provider sees every item; the first answer for an item wins, set covers stay.
        const items = [...new Map(shelves.flatMap((s) => s.items).map((i) => [itemId(i), i])).values()];
        const covers: Record<string, string> = {};
        for (const ext of all) {
          for (const [name, art] of Object.entries(ext.extension.artwork ?? {})) {
            const found = yield* runIn(ext, `artwork ${name}`, art.resolve(items), {});
            for (const [id, url] of Object.entries(found)) covers[id] ??= url;
          }
        }
        shelves = shelves.map((s) => ({ ...s, items: s.items.map((i) => (i.cover || !covers[itemId(i)] ? i : { ...i, cover: covers[itemId(i)] })) }));

        view.setLibrary(shelves, platformsOf(all));
        yield* rebuildMenu;
      }).pipe(Effect.withSpan("Host.reload"));

      const runAction = (name: string, params: unknown): Effect.Effect<void> =>
        Effect.gen(function* () {
          const found = yield* find("actions", name);
          if (Option.isNone(found)) return yield* Effect.logError(`no action "${name}"`);
          const { ext, entry } = found.value as { ext: Installed; entry: NonNullable<Extension["actions"]>[string] };
          const parsed = entry.params.safeParse(params ?? {});
          if (!parsed.success) return yield* Effect.logError(`action ${name}: bad params`, parsed.error.message);
          yield* runIn(ext, `action ${name}`, entry.run(parsed.data), undefined);
        });

      const itemMenu = (item: Item) =>
        Effect.gen(function* () {
          const sections: MenuSection[] = [];
          for (const ext of yield* Ref.get(installedRef)) {
            if (!ext.extension.itemMenu) continue;
            const entries = yield* runIn(ext, "item menu", ext.extension.itemMenu.entries(item), []);
            // The kernel's own entries (Play) come first, without a heading.
            if (entries.length) sections.push({ title: ext.extension.id === KERNEL ? "" : ext.extension.name, entries: [...entries] });
          }
          return sections;
        });

      const library = Library.of({
        shelves: Effect.sync(() => view.allShelves()),
        platforms: Effect.map(Ref.get(installedRef), platformsOf),
        focused: Effect.sync(() => Option.fromNullishOr(view.focusedItem())),
        open: (id, item) => Effect.sync(() => view.openShelf(id, item)),
        step: (delta) => Effect.sync(() => view.step(delta)),
        stepShelf: (delta) => Effect.sync(() => stepWithFeedback("shelf", delta)),
        launch: launchItem,
        reload: Effect.suspend(() => reload),
        mark: (mark, ids, style) => Effect.sync(() => view.setMarks(mark, ids, style)),
        itemMenu,
      });

      const setHome = (screen: string) =>
        Effect.gen(function* () {
          if (!(screen in (yield* Ref.get(screensRef)))) return yield* Effect.logWarning(`no screen "${screen}"`);
          localStorage.setItem(HOME_KEY, screen);
          view.setNav({ home: screen, stack: [] });
        });

      const shell = Shell.of({
        run: (name, params) => Effect.suspend(() => runAction(name, params)),
        open: (screen) =>
          Effect.gen(function* () {
            if (!(screen in (yield* Ref.get(screensRef)))) return yield* Effect.logWarning(`no screen "${screen}"`);
            const nav = view.nav();
            if (nav.stack.at(-1) !== screen) view.setNav({ ...nav, stack: [...nav.stack, screen] });
          }),
        // Back never closes a shelf's own screen: that shelf is still open; another shelf closes it.
        back: Effect.sync(() => {
          const nav = view.nav();
          if (nav.stack.length && nav.stack.at(-1) !== view.currentShelfScreen()) view.setNav({ ...nav, stack: nav.stack.slice(0, -1) });
        }),
        setHome,
        notify: (notice) => Effect.sync(() => void view.notify(notice)),
      });

      /** Search the open shelf: its own screen's extension searches (core.store/search), else core.ui/search. */
      const search = Effect.suspend(() => {
        const screen = view.currentShelf()?.screen;
        return shell.run(screen ? `${screen.split("/")[0]}/search` : "core.ui/search", {});
      });

      /** The kernel's own actions: navigation primitives, the same for every layout. */
      const kernel = defineExtension({
        id: KERNEL,
        name: "kasetka",
        itemMenu: {
          entries: (item) => Effect.succeed([{ title: item.kind === "app" ? "Open" : "Play", action: `${KERNEL}/launch` }]),
        },
        actions: {
          step: action({
            params: z.object({ delta: z.number() }),
            description: "Move focus within the open shelf by delta (±1, or ±columns in a grid); nothing while the Search chip has the focus.",
            run: ({ delta }) => (view.searchFocused() ? Effect.void : library.step(delta)),
          }),
          stepShelf: action({
            params: z.object({ delta: z.number(), hint: z.string().optional() }),
            description: "Open the previous (-1) or next (+1) shelf of the bar (with a vibration; `hint` is shown the first few times it wraps or cannot move).",
            run: ({ delta, hint }) => Effect.sync(() => stepWithFeedback("shelf", delta, hint)),
          }),
          openShelf: action({
            params: z.object({ id: z.string(), item: z.string().optional() }),
            description: "Open the shelf with this id; `item` (an itemId, e.g. rom:ROMs/gb/x.gb) gets focus if it is on it.",
            run: ({ id, item }) => library.open(id, item),
          }),
          explain: action({
            params: z.object({ what: z.string() }),
            description: "Say in a notice what a device feature (system, tasks, overlay) is and how to get it.",
            run: ({ what }) =>
              Effect.sync(() =>
                view.notify(
                  ({
                    system: "Installed as a system app via the kasetka-system Magisk module",
                    tasks: "Exact open apps need kasetka as a system app",
                    overlay: "Needs kasetka's button service on (Accessibility)",
                  } as Record<string, string>)[what] ?? "Works on this device",
                ),
              ),
          }),
          stepFilter: action({
            params: z.object({ delta: z.number(), hint: z.string().optional(), searchAbove: z.boolean().optional() }),
            description:
              "With `searchAbove`, a step up (-1) from the first filter focuses the Search chip (/focus/search; A then searches, a step down goes back) instead of wrapping. Previous (-1) or next (+1) platform filter of the open shelf (All, Android, GB…), with a vibration; `hint` is shown the first few times it wraps or there is nothing to step to (e.g. how to switch category).",
            // Up from the first filter goes to the search above the filters, as in the store.
            run: ({ delta, hint, searchAbove }) =>
              Effect.sync(() => {
                if (view.searchFocused()) return delta > 0 ? view.focusSearch(false) : undefined;
                if (searchAbove && delta < 0 && view.atFirstFilter()) return view.focusSearch(true);
                stepWithFeedback("filter", delta, hint);
              }),
          }),
          search: action({
            params: z.object({}),
            description:
              "Search the open shelf: a shelf drawn by its own screen (the store) searches with its extension's `search` action; any other opens core.ui/search, which filters the shelf by title as you type.",
            run: () => search,
          }),
          setQuery: action({
            params: z.object({ text: z.string() }),
            description: "Filter the open shelf to items whose title contains `text` (\"\" shows all again).",
            run: ({ text }) => Effect.sync(() => view.setQuery(text)),
          }),
          setFilter: action({
            params: z.object({ platform: z.string() }),
            description: "Show one platform on the open shelf; \"\" for all.",
            run: ({ platform }) => Effect.sync(() => view.setFilter(platform)),
          }),
          launch: action({
            params: z.object({}),
            description: "Start the focused item (or search, when the Search chip has the focus).",
            run: () => (view.searchFocused() ? search : Effect.flatMap(library.focused, Option.match({ onNone: () => Effect.void, onSome: launchItem }))),
          }),
          reload: action({ params: z.object({}), description: "Re-read the library, sources and covers from the device.", run: () => library.reload }),
          open: action({ params: z.object({ screen: z.string() }), description: "Open a screen over home, e.g. core.ui/menu.", run: ({ screen }) => shell.open(screen) }),
          back: action({ params: z.object({}), description: "Close the top screen.", run: () => shell.back }),
          setHome: action({ params: z.object({ screen: z.string() }), description: "Switch the home layout.", run: ({ screen }) => setHome(screen) }),
        },
      });

      const contextFor = (id: string, granted: ReadonlySet<Permission>) => {
        let context = Context.make(Storage, storageFor(id)).pipe(Context.add(State, stateFor(id))) as Context.Context<unknown>;
        if (granted.has("apps")) context = Context.add(context, Apps, apps);
        if (granted.has("files")) context = Context.add(context, Files, files);
        if (granted.has("launch")) context = Context.add(context, Launch, launchCap);
        if (granted.has("config")) context = Context.add(context, Config, configCap);
        if (granted.has("net")) context = Context.add(context, Net, netFor(id, granted.has("files")));
        if (granted.has("library")) context = Context.add(context, Library, library);
        if (granted.has("shell")) context = Context.add(context, Shell, shell);
        if (granted.has("radios")) context = Context.add(context, Radios, radios);
        return context as Context.Context<never>;
      };

      const install = (candidates: ReadonlyArray<Candidate>) =>
        Effect.gen(function* () {
          const seen = new Set<string>([KERNEL]);
          const result: Installed[] = [{ extension: kernel, permissions: new Set(), builtin: true, context: contextFor(KERNEL, new Set()) }];
          for (const c of candidates) {
            if (seen.has(c.extension.id)) {
              yield* Effect.logWarning(`extension ${c.extension.id} is installed twice (or uses a reserved id); keeping the first`);
              continue;
            }
            seen.add(c.extension.id);
            const granted = new Set(c.permissions);
            result.push({ extension: c.extension, permissions: granted, builtin: c.builtin, context: contextFor(c.extension.id, granted) });
          }
          yield* Ref.set(installedRef, result);

          // Screens: every extension's, plus a hand-written home from the device (ui/home.json) as "device/home".
          const screens: Record<string, unknown> = {};
          for (const { extension } of result) for (const [name, spec] of Object.entries(extension.screens ?? {})) screens[`${extension.id}/${name}`] = spec;
          const custom = yield* config.read<unknown>("ui/home.json");
          if (Option.isSome(custom)) screens["device/home"] = custom.value;
          yield* Ref.set(screensRef, screens);

          // Home: ui.json, else the last choice made in the menu, else the device's own, else the first layout.
          const ui = Option.getOrNull(yield* config.read<UiConfig>("ui.json"));
          const homes = Object.keys(screens).filter((s) => s.endsWith("/home"));
          const wanted = [ui?.home, safeGet(HOME_KEY), Option.isSome(custom) ? "device/home" : undefined, ...homes];
          view.setNav({ home: wanted.find((s): s is string => !!s && s in screens) ?? "", stack: [] });
        });

      return Host.of({ install, installed: Ref.get(installedRef), reload, launch: launchItem, runAction, screens: Ref.get(screensRef) });
    }),
  );
}

function safeGet(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}
