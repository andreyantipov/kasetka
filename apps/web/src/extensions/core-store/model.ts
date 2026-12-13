import { type KeyState, FRESH_KEY } from "@kasetka/sdk";
import type { Front, Game } from "./catalog";

/**
 * The store screen's state and how the buttons move through it, kept apart from React and Effect so it can be
 * tested. Three views: the front page (a strip of Search and genres on top, then rows of games), a game's page, and
 * search (results over an on-screen keyboard).
 */
export type View = "front" | "game" | "search";

export interface Ui {
  view: View;
  /** The genre the front page is narrowed to; null shows every row. */
  genre: string | null;
  /** The focused row of the front page, and the column in each row by row id. */
  row: number;
  cols: Record<string, number>;
  /** The game whose page is open, and the view it was opened from. */
  game: string | null;
  from: "front" | "search";
  query: string;
  key: KeyState;
  /** In search: on the keyboard or on the results. */
  onResults: boolean;
  result: number;
  /** On a game's page: the focused button (pageActions); whether the Delete dialog is open, and its focused button. */
  action: number;
  confirm: boolean;
  confirmAt: ConfirmButton;
}

export const freshUi: Ui = {
  view: "front",
  genre: null,
  row: 1,
  cols: {},
  game: null,
  from: "front",
  query: "",
  key: FRESH_KEY,
  onResults: false,
  result: 0,
  action: 0,
  confirm: false,
  confirmAt: 0,
};

/** The Delete dialog's buttons: Cancel (focused when it opens), Delete. */
export const CONFIRM = ["cancel", "delete"] as const;
export type ConfirmButton = 0 | 1;

/** A row of the front page: the strip (Search, All, genres), the featured game, or games. */
export interface FrontRow {
  id: string;
  title: string;
  kind: "strip" | "hero" | "games";
  /** Game ids, or for the strip "search", "all" and genre ids. */
  entries: string[];
}

const GRID = 5;

export function rowsOf(front: Front | null | undefined, genre: string | null): FrontRow[] {
  if (!front) return [];
  const strip: FrontRow = { id: "strip", title: "", kind: "strip", entries: ["search", "all", ...front.genres.map((g) => g.id)] };
  if (genre) {
    const games = front.games.filter((g) => g.genres.includes(genre)).map((g) => g.id);
    const title = front.genres.find((g) => g.id === genre)?.title ?? genre;
    const rows: FrontRow[] = [];
    for (let i = 0; i < games.length; i += GRID) rows.push({ id: `grid:${i}`, title: i === 0 ? title : "", kind: "games", entries: games.slice(i, i + GRID) });
    return [strip, ...rows];
  }
  const hero: FrontRow[] = front.featured ? [{ id: "hero", title: "", kind: "hero", entries: [front.featured] }] : [];
  return [strip, ...hero, ...front.rows.filter((r) => r.games.length).map((r): FrontRow => ({ id: r.id, title: r.title, kind: "games", entries: r.games }))];
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export const colOf = (ui: Ui, row: FrontRow | undefined) => (row ? clamp(ui.cols[row.id] ?? 0, 0, row.entries.length - 1) : 0);

/** What has focus on the front page. */
export function focusedEntry(ui: Ui, rows: FrontRow[]): { row: FrontRow; entry: string } | undefined {
  const row = rows[clamp(ui.row, 0, rows.length - 1)];
  return row ? { row, entry: row.entries[colOf(ui, row)] } : undefined;
}

/** The D-pad on the front page; grids keep the column when moving between their rows. */
export function moveFront(ui: Ui, rows: FrontRow[], dx: number, dy: number): Ui {
  if (!rows.length) return ui;
  const at = clamp(ui.row, 0, rows.length - 1);
  if (dy) {
    const next = clamp(at + dy, 0, rows.length - 1);
    const from = rows[at];
    const to = rows[next];
    const cols = from.id.startsWith("grid:") && to.id.startsWith("grid:") ? { ...ui.cols, [to.id]: colOf(ui, from) } : ui.cols;
    return { ...ui, row: next, cols };
  }
  const row = rows[at];
  return { ...ui, row: at, cols: { ...ui.cols, [row.id]: clamp(colOf(ui, row) + dx, 0, row.entries.length - 1) } };
}

/** The front page narrowed to a genre (or every row again), the focus kept on the strip. */
export const withGenre = (ui: Ui, genre: string | null, front: Front | null | undefined): Ui => {
  const rows = rowsOf(front, genre);
  const strip = rows[0];
  return { ...ui, genre, row: 0, cols: { strip: strip ? Math.max(0, strip.entries.indexOf(genre ?? "all")) : 0 } };
};

export const gameById = (front: Front | null | undefined, extra: ReadonlyArray<Game>, id: string | null): Game | undefined =>
  id ? (front?.games.find((g) => g.id === id) ?? extra.find((g) => g.id === id)) : undefined;

/**
 * What is on the device, to tell which games are there: ROM files by lower-case name (with and without the
 * extension) → their path, and installed app packages.
 */
export interface Owned {
  roms: Record<string, string>;
  apps: string[];
}

export const noneOwned: Owned = { roms: {}, apps: [] };

const stem = (name: string) => name.toLowerCase().replace(/\.[^.]+$/, "");

/** Where a game is on the device: its app, or its ROM file (by file name, or one named after its title). */
export function ownedAs(owned: Owned | null | undefined, g: Game): { kind: "app"; package: string } | { kind: "rom"; path: string } | undefined {
  if (!owned) return undefined;
  if (g.package) return owned.apps.includes(g.package) ? { kind: "app", package: g.package } : undefined;
  const path = owned.roms[g.fileName.toLowerCase()] ?? owned.roms[stem(g.fileName)] ?? owned.roms[g.title.toLowerCase()];
  return path ? { kind: "rom", path } : undefined;
}

export const owns = (owned: Owned | null | undefined, g: Game) => ownedAs(owned, g) !== undefined;

/** The buttons on a game's page: Get, or Play / Show in Games / Delete once it is on the device. */
export type PageAction = "get" | "play" | "show" | "delete";
export const pageActions = (owned: boolean): PageAction[] => (owned ? ["play", "show", "delete"] : ["get"]);

/** L1/R1 on the front page: the previous or next genre (All, then each genre), wrapping; focus on its games. */
export function stepGenre(ui: Ui, front: Front | null | undefined, delta: number): Ui {
  if (!front) return ui;
  const all = [null, ...front.genres.map((g) => g.id)];
  const at = Math.max(0, all.indexOf(ui.genre));
  const genre = all[(at + delta + all.length) % all.length];
  const next = withGenre(ui, genre, front);
  return { ...next, row: rowsOf(front, genre).length > 1 ? 1 : 0 };
}
