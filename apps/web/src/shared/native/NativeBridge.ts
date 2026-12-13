import type { AndroidApp, IntentSpec } from "@kasetka/schema";
import type { DeviceInfo } from "@kasetka/sdk";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { mockDevice } from "./mock";

/** Shape of `window.KasetkaNative`, implemented in apps/android/.../bridge/Bridge.kt. Everything crosses as JSON strings. */
export interface NativeApi {
  listApps(): string;
  listFiles(dir: string, extensionsJson: string): string;
  launchApp(packageName: string): boolean;
  /** A short vibration: "tick", "click", "heavy", "double" (Bridge.kt). */
  haptic?(kind: string): void;
  /** The current palette and design tokens, for the native cards drawn over games (JSON). */
  setTheme?(json: string): void;
  /** JSON { system, tasks, overlay }: what this install can do (Device.kt). */
  device?(): string;
  /** Brings an open app back where it was. */
  resumeApp?(packageName: string): boolean;
  /** JSON array of the apps open now (exact as a system app, else what kasetka started). */
  runningPackages(): string;
  /** Stops an app left open behind kasetka, and forgets it. */
  stopApp(packageName: string): boolean;
  launchIntent(json: string): boolean;
  readConfig(name: string): string | null | undefined;
  /** HTTPS GET in the background; answers through window.kasetka.onNet(id, ok, body). */
  httpGet(url: string, id: string): void;
  /** HTTPS download to a path under /sdcard/kasetka/{covers,data}/, or "/…" under /sdcard; answers onNet(id, ok, savedPath). */
  download(url: string, dest: string, id: string): void;
  /** Deletes a file under /sdcard (relative path), never in kasetka/ or Android/. */
  deleteFile?(path: string): boolean;
  /** Installs a downloaded APK (under /sdcard/kasetka/data/); Android asks to confirm; answers onNet(id, ok, package). */
  installApk?(path: string, id: string): void;
  /** Uninstalls an app; Android asks to confirm; answers onNet(id, ok, package). */
  uninstallApp?(packageName: string, id: string): void;
}

declare global {
  interface Window {
    KasetkaNative?: NativeApi;
  }
}

/** Where the Android shell serves images from /sdcard (MediaHandler.kt). */
export const MEDIA_BASE = "/media/";

/** The native side refused to start something (package missing, intent unresolvable). */
export class LaunchRefused extends Schema.TaggedError<LaunchRefused>()("LaunchRefused", {
  target: Schema.String,
}) {}

/** A background request failed. */
export class RequestFailed extends Schema.TaggedError<RequestFailed>()("RequestFailed", { url: Schema.String }) {}

type NetCallback = (ok: boolean, payload: string) => void;
const pending = new Map<string, NetCallback>();
let nextId = 0;

/** Wires window.kasetka.onNet once; native calls it when a request finishes. */
function netCall(start: (id: string) => void, url: string): Effect.Effect<string, RequestFailed> {
  window.kasetka = {
    ...window.kasetka,
    onNet: (id: string, ok: boolean, payload: string) => {
      pending.get(id)?.(ok, payload);
      pending.delete(id);
    },
  };
  return Effect.callback<string, RequestFailed>((resume) => {
    const id = `n${nextId++}`;
    pending.set(id, (ok, payload) => resume(ok ? Effect.succeed(payload) : Effect.fail(new RequestFailed({ url }))));
    start(id);
    return Effect.sync(() => pending.delete(id));
  });
}

/** The only door to Android. Swap the layer to run on a desktop browser or in tests. */
export class NativeBridge extends Context.Service<NativeBridge, {
  readonly listApps: Effect.Effect<ReadonlyArray<AndroidApp>>;
  /** Paths relative to /sdcard. */
  listFiles(dir: string, extensions: ReadonlyArray<string>): Effect.Effect<ReadonlyArray<string>>;
  launchApp(packageName: string): Effect.Effect<void, LaunchRefused>;
  readonly runningApps: Effect.Effect<ReadonlyArray<string>>;
  readonly device: Effect.Effect<DeviceInfo>;
  resumeApp(packageName: string): Effect.Effect<void, LaunchRefused>;
  stopApp(packageName: string): Effect.Effect<void>;
  launchIntent(intent: IntentSpec): Effect.Effect<void, LaunchRefused>;
  /** Raw text of /sdcard/kasetka/<name>, if present. */
  readConfig(name: string): Effect.Effect<Option.Option<string>>;
  httpGet(url: string): Effect.Effect<string, RequestFailed>;
  /** `dest` relative to /sdcard/kasetka/; returns the saved path relative to /sdcard. */
  download(url: string, dest: string): Effect.Effect<string, RequestFailed>;
  deleteFile(path: string): Effect.Effect<boolean>;
  /** Resolves with the installed package name once the user confirmed and Android installed it. */
  installApk(path: string): Effect.Effect<string, RequestFailed>;
  uninstallApp(packageName: string): Effect.Effect<void, RequestFailed>;
}>()("kasetka/shared/native/NativeBridge") {
  static fromApi(api: NativeApi) {
    return NativeBridge.of({
      listApps: Effect.sync(() => JSON.parse(api.listApps()) as AndroidApp[]),
      listFiles: (dir, extensions) => Effect.sync(() => JSON.parse(api.listFiles(dir, JSON.stringify(extensions))) as string[]),
      launchApp: (pkg) => (api.launchApp(pkg) ? Effect.void : Effect.fail(new LaunchRefused({ target: pkg }))),
      runningApps: Effect.sync(() => {
        try {
          return JSON.parse(api.runningPackages?.() ?? "[]") as string[];
        } catch {
          return [];
        }
      }),
      stopApp: (pkg) => Effect.sync(() => void api.stopApp?.(pkg)),
      device: Effect.sync(() => {
        try {
          return { system: false, tasks: false, overlay: false, ...JSON.parse(api.device?.() ?? "{}") } as DeviceInfo;
        } catch {
          return { system: false, tasks: false, overlay: false };
        }
      }),
      resumeApp: (pkg) => (api.resumeApp?.(pkg) ? Effect.void : Effect.fail(new LaunchRefused({ target: pkg }))),
      launchIntent: (intent) =>
        api.launchIntent(JSON.stringify(intent)) ? Effect.void : Effect.fail(new LaunchRefused({ target: intent.package })),
      // The Android bridge returns undefined for a Java null.
      readConfig: (name) => Effect.sync(() => Option.fromNullishOr(api.readConfig(name))),
      httpGet: (url) => netCall((id) => api.httpGet(url, id), url),
      download: (url, dest) => netCall((id) => api.download(url, dest, id), url),
      deleteFile: (path) => Effect.sync(() => api.deleteFile?.(path) ?? false),
      installApk: (path) => netCall((id) => (api.installApk ? api.installApk(path, id) : window.kasetka?.onNet?.(id, false, "")), path),
      uninstallApp: (pkg) => Effect.asVoid(netCall((id) => (api.uninstallApp ? api.uninstallApp(pkg, id) : window.kasetka?.onNet?.(id, false, "")), pkg)),
    });
  }

  /** The real device when running inside the APK, otherwise a small fake device (`pnpm dev`). */
  static readonly layer = Layer.sync(NativeBridge, () => NativeBridge.fromApi(window.KasetkaNative ?? mockDevice()));

  /** A scripted device for tests. */
  static layerTest(api: Partial<NativeApi>) {
    return Layer.succeed(NativeBridge, NativeBridge.fromApi({ ...mockDevice(), ...api }));
  }
}
