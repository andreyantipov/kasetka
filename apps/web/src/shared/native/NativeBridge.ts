import type { AndroidApp, IntentSpec } from "@kasetka/schema";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { mockDevice } from "./mock";

/** Shape of `window.KasetkaNative`, implemented in apps/android/.../bridge/Bridge.kt. Everything crosses as JSON strings. */
export interface NativeApi {
  listApps(): string;
  listFiles(dir: string, extensionsJson: string): string;
  launchApp(packageName: string): boolean;
  launchIntent(json: string): boolean;
  readConfig(name: string): string | null | undefined;
}

declare global {
  interface Window {
    KasetkaNative?: NativeApi;
  }
}

/** The native side refused to start something (package missing, intent unresolvable). */
export class LaunchRefused extends Schema.TaggedError<LaunchRefused>()("LaunchRefused", {
  target: Schema.String,
}) {}

/** The only door to Android. Swap the layer to run on a desktop browser or in tests. */
export class NativeBridge extends Context.Service<NativeBridge, {
  readonly listApps: Effect.Effect<ReadonlyArray<AndroidApp>>;
  /** Paths relative to /sdcard. */
  listFiles(dir: string, extensions: ReadonlyArray<string>): Effect.Effect<ReadonlyArray<string>>;
  launchApp(packageName: string): Effect.Effect<void, LaunchRefused>;
  launchIntent(intent: IntentSpec): Effect.Effect<void, LaunchRefused>;
  /** Raw text of /sdcard/kasetka/<name>, if present. */
  readConfig(name: string): Effect.Effect<Option.Option<string>>;
}>()("kasetka/shared/native/NativeBridge") {
  static fromApi(api: NativeApi) {
    return NativeBridge.of({
      listApps: Effect.sync(() => JSON.parse(api.listApps()) as AndroidApp[]),
      listFiles: (dir, extensions) => Effect.sync(() => JSON.parse(api.listFiles(dir, JSON.stringify(extensions))) as string[]),
      launchApp: (pkg) => (api.launchApp(pkg) ? Effect.void : Effect.fail(new LaunchRefused({ target: pkg }))),
      launchIntent: (intent) =>
        api.launchIntent(JSON.stringify(intent)) ? Effect.void : Effect.fail(new LaunchRefused({ target: intent.package })),
      // The Android bridge returns undefined for a Java null.
      readConfig: (name) => Effect.sync(() => Option.fromNullishOr(api.readConfig(name))),
    });
  }

  /** The real device when running inside the APK, otherwise a small fake device (`pnpm dev`). */
  static readonly layer = Layer.sync(NativeBridge, () => NativeBridge.fromApi(window.KasetkaNative ?? mockDevice()));

  /** A scripted device for tests. */
  static layerTest(api: Partial<NativeApi>) {
    return Layer.succeed(NativeBridge, NativeBridge.fromApi({ ...mockDevice(), ...api }));
  }
}
