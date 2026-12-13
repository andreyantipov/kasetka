import { describe, expect, it } from "vitest";
import { apiRoot, type Front, type Game } from "./catalog";
import { focusedEntry, freshUi, moveFront, ownedAs, owns, pageActions, rowsOf, stepGenre, withGenre } from "./model";

const g = (id: string, genres: string[]): Game => ({
  id, title: id, author: "a", year: 2020, platform: "gb", genres, summary: "", license: "MIT", licenseUrl: null, homepage: null,
  fileName: `${id}.GB`, size: 1, sha256: null, cover: `v1/covers/${id}`, file: `v1/games/${id}/file`, added: "2026-01-01",
});
const games = ["a", "b", "c", "d", "e", "f", "h"].map((id, i) => g(id, i % 2 ? ["puzzle"] : ["action"]));
const front: Front = {
  version: 1,
  featured: "a",
  genres: [{ id: "action", title: "Action", count: 4 }, { id: "puzzle", title: "Puzzle", count: 3 }],
  rows: [{ id: "new", title: "New", games: games.map((x) => x.id) }, { id: "genre:action", title: "Action", games: ["a", "c", "e", "h"] }],
  games,
};

describe("store screen model", () => {
  it("the front page: the strip, the featured game, then the rows; down from the strip lands on the hero", () => {
    const rows = rowsOf(front, null);
    expect(rows.map((r) => r.kind)).toEqual(["strip", "hero", "games", "games"]);
    expect(rows[0].entries).toEqual(["search", "all", "action", "puzzle"]);
    expect(focusedEntry(freshUi, rows)?.entry).toBe("a");
    const right = moveFront(moveFront(freshUi, rows, 0, 1), rows, 3, 0);
    expect(focusedEntry(right, rows)?.entry).toBe("d");
    expect(focusedEntry(moveFront(right, rows, 99, 0), rows)?.entry).toBe("h"); // stops at the end, no wrap
  });

  it("a genre: its games as a grid; moving down a grid keeps the column; B-style reset goes back to All", () => {
    const ui = withGenre(freshUi, "action", front);
    const rows = rowsOf(front, "action");
    expect(rows.map((r) => r.entries.length)).toEqual([4, 4]);
    expect(focusedEntry(ui, rows)?.entry).toBe("action");
    const big = { ...front, games: Array.from({ length: 12 }, (_, i) => g(`x${i}`, ["action"])) };
    const grid = rowsOf(big, "action");
    expect(grid.map((r) => r.entries.length)).toEqual([4, 5, 5, 2]);
    const at = moveFront(moveFront(moveFront(ui, grid, 0, 1), grid, 3, 0), grid, 0, 1);
    expect(focusedEntry(at, grid)?.entry).toBe("x8");
    expect(withGenre(at, null, front).genre).toBeNull();
  });

  it("owning: a ROM by file name or title, an Android game by its package; store.json gives the API root", () => {
    const roms = (...names: string[]) => ({ roms: Object.fromEntries(names.map((n) => [n, `ROMs/gb/${n}`])), apps: [] });
    expect(ownedAs(roms("a.gb"), games[0])).toEqual({ kind: "rom", path: "ROMs/gb/a.gb" });
    expect(owns(roms("b.gb"), games[0])).toBe(false);
    expect(owns(roms("a"), games[0])).toBe(true); // a ROM named after the title
    const apk = { ...games[0], package: "app.x", fileName: "a.apk" };
    expect(ownedAs({ roms: { a: "ROMs/gb/a.gb" }, apps: [] }, apk)).toBeUndefined();
    expect(ownedAs({ roms: {}, apps: ["app.x"] }, apk)).toEqual({ kind: "app", package: "app.x" });
    expect(pageActions(false)).toEqual(["get"]);
    expect(pageActions(true)).toEqual(["play", "show", "delete"]);
    expect(apiRoot({ api: "https://s.example/" })).toBe("https://s.example/");
    expect(apiRoot({ catalog: "https://s.example/v1/catalog" })).toBe("https://s.example/");
    expect(apiRoot({ api: "file:///x" })).toBeUndefined();
  });

  it("L1/R1 steps through All and the genres, wrapping, focus on the games", () => {
    const action = stepGenre(freshUi, front, 1);
    expect([action.genre, action.row]).toEqual(["action", 1]);
    expect(stepGenre(action, front, 1).genre).toBe("puzzle");
    expect(stepGenre(stepGenre(action, front, 1), front, 1).genre).toBeNull();
    expect(stepGenre(freshUi, front, -1).genre).toBe("puzzle");
  });
});
