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
 * One shelf. Its items come from any combination of:
 * - `items`: listed explicitly;
 * - `apps`: installed apps matching a filter. An app lands on the first shelf whose filter claims it;
 * - `roms`: files found in a folder, started with an emulator from emulators.json.
 * Shelves that end up empty are not shown.
 */
export interface ShelfRule {
  id: string;
  title: string;
  items?: Item[];
  apps?: AppFilter;
  roms?: RomSource;
}

export interface AppFilter {
  /** These packages, in this order. */
  include?: string[];
  /** Apps whose declared category is one of these. */
  category?: string[];
  /** Restrict `rest` to system (true) or user-installed (false) apps. */
  system?: boolean;
  /** Every app no earlier shelf claimed. */
  rest?: boolean;
}

export interface RomSource {
  /** Folder relative to /sdcard, e.g. "ROMs/gba". Scanned recursively. */
  dir: string;
  /** Lowercase extensions without dots. */
  extensions: string[];
  /** Key in emulators.json. */
  emulator: string;
  /** Values substituted into the emulator's intent template as {name}, e.g. { "core": "mgba" }. */
  args?: Record<string, string>;
}

export type Item =
  | { kind: "app"; title: string; package: string; icon?: string }
  | { kind: "rom"; title: string; path: string; emulator: string; args?: Record<string, string> };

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
  package: string;
  activity?: string;
  action?: string;
  data?: string;
  type?: string;
  extras?: Record<string, string | number | boolean>;
  flags?: ("clear_task" | "clear_top" | "no_history" | "grant_read")[];
}
