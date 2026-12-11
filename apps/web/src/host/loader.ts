import type { ExtensionManifest, ExtensionsConfig } from "@kasetka/schema";
import type { Extension } from "@kasetka/sdk";
import { Effect, Option, Schema } from "effect";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { NativeBridge } from "../shared/native/NativeBridge";
import { type Candidate, isPermission } from "./Host";
import { rewriteImports, sharedModuleUrls } from "./modules";

/** Folder (relative to /sdcard) the native shell serves at /ext/. */
export const EXTENSIONS_DIR = "kasetka/extensions";
const BASE = "/ext/";

export class ExtensionLoadError extends Schema.TaggedError<ExtensionLoadError>()("ExtensionLoadError", {
  path: Schema.String,
  reason: Schema.String,
}) {}

const fetchText = (url: string) =>
  Effect.tryPromise({
    try: async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.text();
    },
    catch: (e) => new ExtensionLoadError({ path: url, reason: String(e) }),
  });

const loadOne = (manifestPath: string) =>
  Effect.gen(function* () {
    const folder = manifestPath.slice(EXTENSIONS_DIR.length + 1, manifestPath.lastIndexOf("/"));
    const manifest = yield* fetchText(`${BASE}${folder}/manifest.json`).pipe(
      Effect.flatMap((text) =>
        Effect.try({ try: () => JSON.parse(text) as ExtensionManifest, catch: () => new ExtensionLoadError({ path: manifestPath, reason: "manifest is not JSON" }) }),
      ),
    );
    if (!manifest.id || !manifest.main) return yield* new ExtensionLoadError({ path: manifestPath, reason: "manifest needs id and main" });

    const code = yield* fetchText(`${BASE}${folder}/${manifest.main}`);
    const url = URL.createObjectURL(new Blob([rewriteImports(code, sharedModuleUrls())], { type: "text/javascript" }));
    const module = yield* Effect.tryPromise({
      try: () => import(/* @vite-ignore */ url) as Promise<{ default?: Extension }>,
      catch: (e) => new ExtensionLoadError({ path: manifest.main, reason: `module failed to load: ${e}` }),
    });
    const extension = module.default;
    if (!extension || extension.id !== manifest.id) {
      return yield* new ExtensionLoadError({ path: manifestPath, reason: `default export must be the extension "${manifest.id}"` });
    }
    const requested = manifest.permissions ?? [];
    const permissions = requested.filter(isPermission);
    if (permissions.length !== requested.length) yield* Effect.logWarning(`${manifest.id}: unknown permissions ignored`, requested);
    yield* Effect.logInfo(`extension ${manifest.id} ${manifest.version} loaded`, permissions);
    return { extension, permissions, builtin: false } satisfies Candidate;
  });

/** Third-party extensions found under /sdcard/kasetka/extensions/<id>/manifest.json. Broken ones are logged and skipped. */
export const loadExternal = Effect.gen(function* () {
  const native = yield* NativeBridge;
  const manifests = (yield* native.listFiles(EXTENSIONS_DIR, ["json"])).filter((p) => /^kasetka\/extensions\/[^/]+\/manifest\.json$/.test(p));
  const loaded = yield* Effect.forEach(manifests, (path) =>
    loadOne(path).pipe(
      Effect.map(Option.some),
      Effect.catch((e) => Effect.logError(`extension at ${path} not loaded`, e).pipe(Effect.as(Option.none<Candidate>()))),
    ),
  );
  return loaded.flatMap((o) => (Option.isSome(o) ? [o.value] : []));
});

/** Drops extensions listed as disabled in /sdcard/kasetka/extensions.json. */
export const filterDisabled = (candidates: ReadonlyArray<Candidate>) =>
  Effect.gen(function* () {
    const config = Option.getOrNull(yield* (yield* DeviceConfig).read<ExtensionsConfig>("extensions.json"));
    const disabled = new Set(config?.disabled ?? []);
    return candidates.filter((c) => !disabled.has(c.extension.id));
  });
