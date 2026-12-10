/**
 * Types of the plain-file config that lives on the device under /sdcard/kasetka/.
 * The launcher, the CLI and AI agents all read and write these same files (docs/config.md).
 */

/** An installed Android app, as reported by the native bridge. */
export interface AndroidApp {
  package: string;
  label: string;
}

/** /sdcard/kasetka/library.json */
export interface Library {
  version: 1;
  shelves: Shelf[];
}

export interface Shelf {
  id: string; // "gba", "psx", "android", ...
  title: string;
  items: Item[];
}

export type Item =
  | { kind: "rom"; title: string; path: string; system: string; emulator?: string }
  | { kind: "app"; title: string; package: string };
