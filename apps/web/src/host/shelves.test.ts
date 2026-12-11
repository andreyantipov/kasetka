import { type AndroidApp, type Item, itemId, type Library } from "@kasetka/schema";
import { describe, expect, it } from "vitest";
import { buildShelves, sourcesOf } from "./shelves";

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
  it("lets specific filters match on every shelf, and keeps what they match out of rest shelves", () => {
    const shelves = ids({
      version: 1,
      shelves: [
        { id: "games", title: "Games", apps: { include: ["org.chess"], category: ["game"] } },
        { id: "apps", title: "Apps", apps: { rest: true, system: false } },
        { id: "android", title: "Android", bar: false, apps: { category: ["game"] } },
        { id: "system", title: "System", apps: { rest: true } },
      ],
    });
    expect(shelves.games).toEqual(["org.chess", "com.game.one"]);
    expect(shelves.android).toEqual(["com.game.one"]);
    expect(shelves.apps).toEqual(["com.vendor.junk"]);
    expect(shelves.system).toEqual(["com.android.settings"]);
  });

  it("drops hidden apps and empty shelves, and marks shelves kept out of the bar", () => {
    const library: Library = {
      version: 1,
      hide: ["com.vendor.junk"],
      shelves: [
        { id: "apps", title: "Apps", bar: false, apps: { rest: true, system: false } },
        { id: "widgets", title: "Widgets", apps: { category: ["widget"] } },
      ],
    };
    expect(ids(library).apps).toEqual(["com.game.one", "org.chess"]);
    expect(ids(library)).not.toHaveProperty("widgets");
    expect(buildShelves(library, installed, {})[0].bar).toBe(false);
  });

  it("puts apps on the android platform and appends sourced items after them", () => {
    const rule = { id: "gba", title: "GBA", roms: { platform: "gba", dir: "ROMs/gba", extensions: ["gba"], emulator: "retroarch" }, source: { from: "x/y" } };
    expect(sourcesOf(rule)).toEqual([{ from: "x/y" }, { from: "core.roms/folder", params: rule.roms }]);
    const rom: Item = { kind: "rom", title: "Apotris", path: "ROMs/gba/Apotris.gba", emulator: "retroarch", platform: "gba" };
    const [shelf] = buildShelves({ version: 1, shelves: [{ ...rule, apps: { category: ["game"] } }] }, installed, { gba: [rom] });
    expect(shelf.items.map((i) => i.platform)).toEqual(["android", "gba"]);
  });
});
