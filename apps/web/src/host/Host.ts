import type { Item, Library } from "@kasetka/schema";
import { launcherKey } from "@kasetka/schema";
import { Apps, Config, type Extension, Files, Launch, type Permission, Shell, Storage } from "@kasetka/sdk";
import { Context, Effect, Layer, Option, Ref } from "effect";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { NativeBridge } from "../shared/native/NativeBridge";
import defaultLibrary from "./library.json";
import { buildShelves, sourceOf } from "./shelves";
import { currentShelf, selectedItem, setShelves, shelfIds, store } from "./store";

/** An extension as installed: what it may use is fixed here, by the shell. */
export interface Installed {
  extension: Extension;
  permissions: ReadonlySet<Permission>;
  builtin: boolean;
  /** Its capabilities: only the permitted services, plus Storage scoped to it. */
  context: Context.Context<never>;
}

export interface Candidate {
  extension: Extension;
  /** For third-party extensions, the manifest's list; built-ins get what they declare. */
  permissions: ReadonlyArray<Permission>;
  builtin: boolean;
}

const PERMISSIONS: ReadonlyArray<Permission> = ["apps", "files", "launch", "config", "shell"];
export const isPermission = (p: string): p is Permission => (PERMISSIONS as ReadonlyArray<string>).includes(p);

/**
 * The kernel: installs extensions, gives each its capabilities, and composes their contributions
 * into shelves, launching and actions. The shell has no features of its own beyond this.
 */
export class Host extends Context.Service<Host, {
  install(candidates: ReadonlyArray<Candidate>): Effect.Effect<void>;
  readonly installed: Effect.Effect<ReadonlyArray<Installed>>;
  /** Rebuilds every shelf from library.json, extension shelves and sources. */
  readonly reload: Effect.Effect<void>;
  launch(item: Item): Effect.Effect<void>;
  /** Runs an action by "<extension>/<name>" or bare name; params are validated against its schema. */
  runAction(name: string, params: unknown): Effect.Effect<void>;
}>()("kasetka/host/Host") {
  static readonly layer = Layer.effect(
    Host,
    Effect.gen(function* () {
      const native = yield* NativeBridge;
      const config = yield* DeviceConfig;
      const installedRef = yield* Ref.make<ReadonlyArray<Installed>>([]);

      // Capability implementations shared by every extension that is granted them.
      const apps = Apps.of({ list: native.listApps });
      const files = Files.of({ list: native.listFiles });
      const launch = Launch.of({ app: native.launchApp, intent: native.launchIntent });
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

      /** Runs an extension's effect inside its own capability context; failures are logged, never fatal. */
      const runIn = <A>(ext: Installed, what: string, effect: Effect.Effect<A, unknown, any>, fallback: A) =>
        (effect as Effect.Effect<A, unknown, never>).pipe(
          Effect.provideContext(ext.context),
          Effect.catchCause((cause) => Effect.logError(`${ext.extension.id}: ${what} failed`, cause).pipe(Effect.as(fallback))),
          Effect.annotateLogs("extension", ext.extension.id),
        );

      const find = <K extends keyof Extension>(key: K, name: string) =>
        Effect.map(Ref.get(installedRef), (all) => {
          const [extId, bare] = name.includes("/") ? [name.slice(0, name.lastIndexOf("/")), name.slice(name.lastIndexOf("/") + 1)] : [null, name];
          for (const ext of all) {
            if (extId !== null && ext.extension.id !== extId) continue;
            const entry = (ext.extension[key] as Record<string, unknown> | undefined)?.[bare];
            if (entry) return Option.some({ ext, entry });
          }
          return Option.none();
        });

      const launchItem = (item: Item): Effect.Effect<void> =>
        Effect.gen(function* () {
          const found = yield* find("launchers", launcherKey(item));
          if (Option.isNone(found)) return yield* Effect.logError(`no extension launches "${launcherKey(item)}" items`);
          const { ext, entry } = found.value as { ext: Installed; entry: NonNullable<Extension["launchers"]>[string] };
          yield* runIn(ext, `launching ${item.title}`, entry.launch(item), undefined);
        });

      const reload: Effect.Effect<void> = Effect.gen(function* () {
        const all = yield* Ref.get(installedRef);
        const base = Option.getOrElse(yield* config.read<Library>("library.json"), () => defaultLibrary as Library);
        // Shelves contributed by extensions join the library unless it already has (or hides) that id.
        const known = new Set(base.shelves.map((s) => s.id));
        const extra = all.flatMap((e) => e.extension.shelves ?? []).filter((s) => !known.has(s.id));
        const library: Library = { ...base, shelves: [...base.shelves, ...extra] };

        const installedApps = yield* native.listApps;
        const sourced = yield* Effect.forEach(library.shelves, (rule) =>
          Effect.gen(function* () {
            const ref = sourceOf(rule);
            if (!ref) return [rule.id, []] as const;
            const found = yield* find("sources", ref.from);
            if (Option.isNone(found)) {
              yield* Effect.logWarning(`shelf ${rule.id}: no source "${ref.from}"`);
              return [rule.id, []] as const;
            }
            const { ext, entry } = found.value as { ext: Installed; entry: NonNullable<Extension["sources"]>[string] };
            return [rule.id, yield* runIn(ext, `source ${ref.from}`, entry.run(ref.params ?? {}), [] as ReadonlyArray<Item>)] as const;
          }),
        );
        setShelves(buildShelves(library, installedApps, Object.fromEntries(sourced)));
      }).pipe(Effect.withSpan("Host.reload"));

      const shell = Shell.of({
        selected: Effect.sync(() => Option.fromNullishOr(selectedItem())),
        currentShelf: Effect.sync(() => Option.fromNullishOr(currentShelf()?.id)),
        moveItem: (delta) => Effect.sync(() => store.set("/ui/item", Number(store.get("/ui/item") ?? 0) + delta)),
        moveShelf: (delta) =>
          Effect.sync(() => {
            const ids = shelfIds();
            if (ids.length === 0) return;
            const at = Math.max(0, ids.indexOf(currentShelf()?.id ?? ""));
            store.set("/ui/shelf", ids[(at + delta + ids.length) % ids.length]);
          }),
        openShelf: (id) => Effect.sync(() => (shelfIds().includes(id) ? store.set("/ui/shelf", id) : undefined)),
        launch: launchItem,
        reload: Effect.suspend(() => reload),
      });

      const install = (candidates: ReadonlyArray<Candidate>) =>
        Effect.gen(function* () {
          const seen = new Set<string>();
          const result: Installed[] = [];
          for (const c of candidates) {
            if (seen.has(c.extension.id)) {
              yield* Effect.logWarning(`extension ${c.extension.id} is installed twice; keeping the first`);
              continue;
            }
            seen.add(c.extension.id);
            const permissions = new Set(c.permissions);
            let context = Context.make(Storage, storageFor(c.extension.id)) as Context.Context<unknown>;
            if (permissions.has("apps")) context = Context.add(context, Apps, apps);
            if (permissions.has("files")) context = Context.add(context, Files, files);
            if (permissions.has("launch")) context = Context.add(context, Launch, launch);
            if (permissions.has("config")) context = Context.add(context, Config, configCap);
            if (permissions.has("shell")) context = Context.add(context, Shell, shell);
            result.push({ extension: c.extension, permissions, builtin: c.builtin, context: context as Context.Context<never> });
          }
          yield* Ref.set(installedRef, result);
        });

      const runAction = (name: string, params: unknown) =>
        Effect.gen(function* () {
          const found = yield* find("actions", name);
          if (Option.isNone(found)) return yield* Effect.logError(`no action "${name}"`);
          const { ext, entry } = found.value as { ext: Installed; entry: NonNullable<Extension["actions"]>[string] };
          const parsed = entry.params.safeParse(params ?? {});
          if (!parsed.success) return yield* Effect.logError(`action ${name}: bad params`, parsed.error.message);
          yield* runIn(ext, `action ${name}`, entry.run(parsed.data), undefined);
        });

      return Host.of({ install, installed: Ref.get(installedRef), reload, launch: launchItem, runAction });
    }),
  );
}
