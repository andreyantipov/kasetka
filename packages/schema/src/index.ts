/**
 * Types of the plain-file config that lives on the device under /sdcard/kasetka/.
 * The launcher, the CLI and AI agents all read and write these same files (docs/config.md).
 */

/** An installed, launchable Android app, as reported by the native bridge. */
export interface AndroidApp {
  package: string;
  label: string;
  /** The app's declared android:appCategory ("game", "audio", ...), or null when it declares none. */
  category: string | null;
  /** Preinstalled with the OS. */
  system: boolean;
  /** Icon URL served by the launcher itself. */
  icon: string;
}

/** /sdcard/kasetka/library.json — rules that build the shelves. Replaces the bundled default entirely. */
export interface Library {
  version: 1;
  shelves: ShelfRule[];
  /** Packages never shown anywhere. */
  hide?: string[];
}

/**
 * One shelf. Its items come from any combination of, in this order:
 * - `items`: listed explicitly;
 * - `apps`: installed apps matching a filter;
 * - `roms`: files found in a folder, started with an emulator from emulators.json;
 * - `source` / `sources`: items produced by extensions' sources, e.g. { "from": "core.roms/all" }.
 * Shelves that end up empty are not shown.
 */
export interface ShelfRule {
  id: string;
  title: string;
  /** false: not in the top bar, only in the menu (e.g. one shelf per platform). Default true. */
  bar?: boolean;
  /**
   * A screen ("<extension id>/<name>") that shows this shelf instead of the layout, e.g. a storefront. It opens when
   * the shelf does and closes when another shelf opens; switching shelves stays the layout's job (the screen's
   * buttons call kasetka/stepShelf like the layout's do).
   */
  screen?: string;
  items?: Item[];
  apps?: AppFilter;
  roms?: RomSource;
  source?: SourceRef;
  sources?: SourceRef[];
}

/** "<extension id>/<source name>" plus whatever parameters that source accepts. */
export interface SourceRef {
  from: string;
  params?: Record<string, unknown>;
}

/**
 * Which installed apps a shelf shows. `include` and `category` match on every shelf that asks (an app can be both
 * under Games and Android); `rest` takes every app that no such filter matched.
 */
export interface AppFilter {
  /** These packages, in this order. */
  include?: string[];
  /** Apps whose declared category is one of these. */
  category?: string[];
  /** Restrict `rest` to system (true) or user-installed (false) apps. */
  system?: boolean;
  /** Every app no `include`/`category` filter matched (and no earlier `rest` shelf took). */
  rest?: boolean;
}

export interface RomSource {
  /** Platform id the ROMs belong to (decides their media shape and cover lookup), e.g. "gba". */
  platform?: string;
  /** Folder relative to /sdcard, e.g. "ROMs/gba". Scanned recursively. */
  dir: string;
  /** Lowercase extensions without dots. */
  extensions: string[];
  /** Key in emulators.json. */
  emulator: string;
  /** Values substituted into the emulator's intent template as {name}, e.g. { "core": "mgba" }. */
  args?: Record<string, string>;
}

/** What every item may carry besides its kind: the platform it belongs to and a cover image URL. */
interface ItemBase {
  title: string;
  /** Platform id ("android", "gb", "psx", …): decides its media shape (cartridge, disc case, SD card). */
  platform?: string;
  /** Cover art URL; extensions' `artwork` fills it in, layouts generate one when it is missing. */
  cover?: string;
}

export type Item =
  | (ItemBase & { kind: "app"; package: string; icon?: string })
  | (ItemBase & { kind: "rom"; path: string; emulator: string; args?: Record<string, string> })
  /** Anything an extension defines; started by the launcher registered for `type`. */
  | (ItemBase & { kind: "custom"; type: string; id: string; icon?: string; data?: unknown });

/** Launchers are looked up by this key: "app", "rom", or a custom item's `type`. */
export const launcherKey = (item: Item): string => (item.kind === "custom" ? item.type : item.kind);

/** Stable identity of an item across reloads (e.g. for favorites). */
export const itemId = (item: Item): string =>
  item.kind === "app" ? `app:${item.package}` : item.kind === "rom" ? `rom:${item.path}` : `${item.type}:${item.id}`;

/**
 * /sdcard/kasetka/emulators.json — how to start a ROM, as Android intent templates. Merged over the bundled
 * defaults by key. Placeholders: {path} (relative to /sdcard), {absPath}, {uri}, plus a ROM source's `args`.
 */
export type Emulators = Record<string, Emulator>;

export interface Emulator {
  title: string;
  intent: IntentSpec;
}

export interface IntentSpec {
  /** Empty: let Android choose (system screens such as app info). */
  package: string;
  activity?: string;
  action?: string;
  data?: string;
  type?: string;
  extras?: Record<string, string | number | boolean>;
  flags?: ("clear_task" | "clear_top" | "no_history" | "grant_read")[];
}

/** /sdcard/kasetka/extensions/<id>/manifest.json */
export interface ExtensionManifest {
  id: string;
  name: string;
  version: string;
  description?: string;
  /** ES module (built with @kasetka/sdk/vite) whose default export is the extension. */
  main: string;
  /** Capabilities the extension needs: "apps" | "files" | "launch" | "config" | "library" | "shell" | "net". */
  permissions?: string[];
}

/** /sdcard/kasetka/extensions.json */
export interface ExtensionsConfig {
  /** Extension ids not to load (built-in ones included). */
  disabled?: string[];
}

/** /sdcard/kasetka/ui.json — which installed screen is home, e.g. { "home": "grid/home" }. */
export interface UiConfig {
  home?: string;
}
