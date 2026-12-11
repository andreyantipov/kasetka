import { type AndroidApp, type Item, itemId, type Library } from "@kasetka/schema";
import { describe, expect, it } from "vitest";
import { buildShelves, sourceOf } from "./shelves";

export const app = (pkg: string, extra: Partial<AndroidApp> = {}): AndroidApp => ({
  package: pkg,
  label: pkg.split(".").pop()!,
  category: null,
  system: false,
  icon: "",
  ...extra,
});

const installed = [
  app("com.game.one", { category: "game" }),
  app("org.chess"),
  app("com.android.settings", { system: true }),
  app("com.vendor.junk"),
];

const ids = (library: Library, sourced: Record<string, Item[]> = {}) =>
  Object.fromEntries(buildShelves(library, installed, sourced).map((s) => [s.id, s.items.map((i) => (i.kind === "app" ? i.package : itemId(i)))]));

describe("buildShelves", () => {
  it("lets specific shelves claim apps before rest shelves, whatever the shelf order", () => {
    const shelves = ids({
      version: 1,
      shelves: [
        { id: "apps", title: "Apps", apps: { rest: true, system: false } },
        { id: "games", title: "Games", apps: { include: ["org.chess"], category: ["game"] } },
        { id: "system", title: "System", apps: { rest: true } },
      ],
    });
    expect(shelves.games).toEqual(["org.chess", "com.game.one"]);
    expect(shelves.apps).toEqual(["com.vendor.junk"]);
    expect(shelves.system).toEqual(["com.android.settings"]);
  });

  it("drops hidden apps and empty shelves", () => {
    const shelves = ids({
      version: 1,
      hide: ["com.vendor.junk"],
      shelves: [
        { id: "apps", title: "Apps", apps: { rest: true, system: false } },
        { id: "widgets", title: "Widgets", apps: { category: ["widget"] } },
      ],
    });
    expect(shelves.apps).toEqual(["com.game.one", "org.chess"]);
    expect(shelves).not.toHaveProperty("widgets");
  });

  it("appends items from a shelf's source, and treats `roms` as the core.roms folder source", () => {
    const rule = { id: "gba", title: "GBA", roms: { dir: "ROMs/gba", extensions: ["gba"], emulator: "retroarch" } };
    expect(sourceOf(rule)).toEqual({ from: "core.roms/folder", params: { dir: "ROMs/gba", extensions: ["gba"], emulator: "retroarch" } });
    const rom = { kind: "rom" as const, title: "Apotris", path: "ROMs/gba/Apotris.gba", emulator: "retroarch" };
    const [shelf] = buildShelves({ version: 1, shelves: [rule] }, [], { gba: [rom] });
    expect(shelf.items).toEqual([rom]);
  });
});
