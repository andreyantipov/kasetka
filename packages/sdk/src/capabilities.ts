import type { AndroidApp, IntentSpec, Item } from "@kasetka/schema";
import { Context, Effect, Option, Schema } from "effect";

/**
 * Capabilities: services the shell provides to extensions. An extension gets only the ones its manifest
 * lists in `permissions` (plus Storage, always scoped to itself) — anything else is simply not in its
 * Effect context. Types here, implementations in the shell.
 */

export type Permission = "apps" | "files" | "launch" | "config" | "shell";

/** The native side refused to start something. */
export class LaunchRefused extends Schema.TaggedError<LaunchRefused>()("LaunchRefused", { target: Schema.String }) {}

/** permission "apps" — installed apps. */
export class Apps extends Context.Service<Apps, {
  readonly list: Effect.Effect<ReadonlyArray<AndroidApp>>;
}>()("kasetka/Apps") {}

/** permission "files" — shared storage (/sdcard), read-only listing. */
export class Files extends Context.Service<Files, {
  /** Files under `dir` (relative to /sdcard, recursive) with one of `extensions`; paths relative to /sdcard. */
  list(dir: string, extensions: ReadonlyArray<string>): Effect.Effect<ReadonlyArray<string>>;
}>()("kasetka/Files") {}

/** permission "launch" — start apps and arbitrary Android intents. */
export class Launch extends Context.Service<Launch, {
  app(packageName: string): Effect.Effect<void, LaunchRefused>;
  intent(intent: IntentSpec): Effect.Effect<void, LaunchRefused>;
}>()("kasetka/Launch") {}

/** permission "config" — JSON files under /sdcard/kasetka/ (user- and agent-editable). */
export class Config extends Context.Service<Config, {
  /** Parsed file, or none when missing or invalid. */
  read<T>(name: string): Effect.Effect<Option.Option<T>>;
}>()("kasetka/Config") {}

/** Always granted — key/value storage private to the extension (survives restarts and updates). */
export class Storage extends Context.Service<Storage, {
  get<T>(key: string): Effect.Effect<Option.Option<T>>;
  set(key: string, value: unknown): Effect.Effect<void>;
}>()("kasetka/Storage") {}

/** permission "shell" — what the launcher is showing, and steering it. */
export class Shell extends Context.Service<Shell, {
  /** The item under the cursor. */
  readonly selected: Effect.Effect<Option.Option<Item>>;
  readonly currentShelf: Effect.Effect<Option.Option<string>>;
  moveItem(delta: number): Effect.Effect<void>;
  moveShelf(delta: number): Effect.Effect<void>;
  openShelf(id: string): Effect.Effect<void>;
  /** Starts an item with whichever launcher handles its kind. */
  launch(item: Item): Effect.Effect<void>;
  /** Rebuilds all shelves (e.g. after a source's data changed). */
  readonly reload: Effect.Effect<void>;
}>()("kasetka/Shell") {}

/** Everything an extension's effects may require; the shell provides the permitted subset. */
export type Capability = Apps | Files | Launch | Config | Storage | Shell;
