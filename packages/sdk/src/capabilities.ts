import type { AndroidApp, IntentSpec, Item } from "@kasetka/schema";
import { Context, Effect, Option, Schema } from "effect";
import type { Platform } from "./media";
import type { MarkStyle, MenuSection, NoticeInit } from "./state";

/**
 * Capabilities: services the shell provides to extensions. An extension gets only the ones its manifest
 * lists in `permissions` (plus Storage and State, always scoped to itself) — anything else is simply not in its
 * Effect context. Types here, implementations in the shell.
 */

export type Permission = "apps" | "files" | "launch" | "config" | "library" | "shell" | "net" | "radios";
export const permissions: ReadonlyArray<Permission> = ["apps", "files", "launch", "config", "library", "shell", "net", "radios"];

/** The native side refused to start something. */
export class LaunchRefused extends Schema.TaggedError<LaunchRefused>()("LaunchRefused", { target: Schema.String }) {}

/** A network request failed (offline, HTTP error, too big, or a destination outside the allowed folders). */
export class NetError extends Schema.TaggedError<NetError>()("NetError", { url: Schema.String }) {}

/** permission "apps" — installed apps. */
export class Apps extends Context.Service<Apps, {
  readonly list: Effect.Effect<ReadonlyArray<AndroidApp>>;
  /**
   * Apps left open: ones kasetka started (or saw in front) and has not stopped. `item` is the id of what was started
   * in it: the app itself, or the ROM an emulator is running.
   */
  readonly running: Effect.Effect<ReadonlyArray<{ package: string; item: string }>>;
  /** Stops a running app (its unsaved state is lost). */
  stop(packageName: string): Effect.Effect<void>;
  /**
   * Installs an APK the extension downloaded (Net.download into its data folder; the saved path). Android asks the
   * user to confirm (and, the first time, to let kasetka install apps). Resolves with the package name once installed.
   */
  install(apkPath: string): Effect.Effect<string, NetError>;
  /** Uninstalls an app; Android asks the user to confirm. Fails if it was not uninstalled. */
  uninstall(packageName: string): Effect.Effect<void, NetError>;
}>()("kasetka/Apps") {}

/** permission "files" — shared storage (/sdcard): listing, and deleting a file (never in kasetka/ or Android/). */
export class Files extends Context.Service<Files, {
  /** Files under `dir` (relative to /sdcard, recursive) with one of `extensions`; paths relative to /sdcard. */
  list(dir: string, extensions: ReadonlyArray<string>): Effect.Effect<ReadonlyArray<string>>;
  /** URL the UI can show an image under /sdcard by (png, jpg, webp, gif). */
  url(path: string): string;
  /** Deletes a file (relative to /sdcard); false if it could not. */
  remove(path: string): Effect.Effect<boolean>;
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

/** permission "net" — HTTPS requests, and downloads into /sdcard/kasetka/covers/ or the extension's data folder. */
export class Net extends Context.Service<Net, {
  /** Body of an HTTPS GET as text (up to a few MB). */
  get(url: string): Effect.Effect<string, NetError>;
  /**
   * Saves an HTTPS resource to `dest`, relative to /sdcard/kasetka/: "covers/…" (shared with the user) or
   * "data/<extension id>/…"; or, with permission "files" too, "/…" relative to /sdcard (a game into its ROM folder),
   * though never into /sdcard/kasetka/ or /sdcard/Android/. Returns the saved path relative to /sdcard.
   */
  download(url: string, dest: string): Effect.Effect<string, NetError>;
}>()("kasetka/Net") {}

/** Always granted — key/value storage private to the extension (survives restarts and updates). */
export class Storage extends Context.Service<Storage, {
  get<T>(key: string): Effect.Effect<Option.Option<T>>;
  set(key: string, value: unknown): Effect.Effect<void>;
}>()("kasetka/Storage") {}

/** Always granted — UI state specs can bind to. Reads anything; writes only under /ext/<extension id>/. */
export class State extends Context.Service<State, {
  /** Any state path, e.g. "/menu/sections" (see `paths`). */
  read<T>(path: string): Effect.Effect<T | undefined>;
  /** Writes /ext/<extension id>/<key>. */
  write(key: string, value: unknown): Effect.Effect<void>;
}>()("kasetka/State") {}

/** A shelf with its items, as the library holds it. */
export interface Shelf {
  id: string;
  title: string;
  bar: boolean;
  /** Shown by this screen instead of the layout (ShelfRule.screen). */
  screen?: string;
  items: ReadonlyArray<Item>;
}

/** permission "library" — the shelves, the platforms, and which item has focus. */
export class Library extends Context.Service<Library, {
  readonly shelves: Effect.Effect<ReadonlyArray<Shelf>>;
  readonly platforms: Effect.Effect<Readonly<Record<string, Platform>>>;
  /** The item in focus on the open shelf. */
  readonly focused: Effect.Effect<Option.Option<Item>>;
  /** Opens a shelf (any, including ones not in the bar), and focuses the item with this itemId if it is there. */
  open(shelfId: string, itemId?: string): Effect.Effect<void>;
  /** Moves focus within the open shelf, wrapping around. Layouts pass ±1, or ±columns for a grid. */
  step(delta: number): Effect.Effect<void>;
  /** Opens the previous (-1) or next (+1) shelf of the bar, wrapping around. */
  stepShelf(delta: number): Effect.Effect<void>;
  /** Starts an item with whichever extension launches its kind. */
  launch(item: Item): Effect.Effect<void>;
  /** Rebuilds every shelf (e.g. after a source's data changed). */
  readonly reload: Effect.Effect<void>;
  /**
   * Puts `mark` (a short glyph, e.g. "★") on exactly these items (by itemId) and takes it off all others;
   * layouts show marks as badges. Call it from a source, so marks follow every reload.
   */
  mark(mark: string, itemIds: ReadonlyArray<string>, style?: MarkStyle): Effect.Effect<void>;
  /** The options menu for an item: every extension's itemMenu entries, one section per extension. */
  itemMenu(item: Item): Effect.Effect<ReadonlyArray<MenuSection>>;
}>()("kasetka/Library") {}

/** permission "shell" — screens, actions, notices. */
export class Shell extends Context.Service<Shell, {
  /** Runs any action by name, e.g. a menu entry's. */
  run(action: string, params?: unknown): Effect.Effect<void>;
  /** Opens a screen ("<extension>/<name>") over the current one. */
  open(screen: string): Effect.Effect<void>;
  /** Closes the top screen; nothing at home. */
  readonly back: Effect.Effect<void>;
  /** Makes a screen the home screen (remembered), e.g. switching layouts. */
  setHome(screen: string): Effect.Effect<void>;
  /** A notification on screen: a short text, or a titled one with a tone and icon (see NoticeInit). */
  notify(notice: string | NoticeInit): Effect.Effect<void>;
}>()("kasetka/Shell") {}

/**
 * permission "radios" — Bluetooth and Wi-Fi: switching them, pairing, connecting, joining networks. Their state is
 * published at /bluetooth and /wifi (see `paths`). Each operation answers whether the device accepted it; some need
 * kasetka installed as a system app (switching radios, connecting and forgetting Bluetooth devices).
 */
export class Radios extends Context.Service<Radios, {
  bluetoothEnable(on: boolean): Effect.Effect<boolean>;
  /** Starts (or stops) looking for Bluetooth devices nearby, for about 12 seconds. */
  bluetoothScan(on: boolean): Effect.Effect<boolean>;
  bluetoothPair(address: string): Effect.Effect<boolean>;
  bluetoothConnect(address: string): Effect.Effect<boolean>;
  bluetoothDisconnect(address: string): Effect.Effect<boolean>;
  /** Unpairs a device. */
  bluetoothForget(address: string): Effect.Effect<boolean>;
  wifiEnable(on: boolean): Effect.Effect<boolean>;
  /** Asks for a fresh list of networks (Android limits how often). */
  readonly wifiScan: Effect.Effect<boolean>;
  /** Joins a network: a saved one as it is, a new one with `password` ("" for an open network). */
  wifiConnect(ssid: string, password: string): Effect.Effect<boolean>;
  wifiForget(ssid: string): Effect.Effect<boolean>;
}>()("kasetka/Radios") {}

/** Everything an extension's effects may require; the shell provides the permitted subset. */
export type Capability = Apps | Files | Launch | Config | Net | Storage | State | Library | Shell | Radios;
