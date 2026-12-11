import type { AndroidApp, Library } from "@kasetka/schema";
import { describe, expect, it } from "vitest";
import { buildShelves, romSources } from "./model";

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

const ids = (library: Library, roms: Record<string, string[]> = {}) =>
  Object.fromEntries(buildShelves(library, installed, roms).map((s) => [s.id, s.items.map((i) => (i.kind === "app" ? i.package : i.path))]));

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

  it("turns scanned ROM files into items titled by file name", () => {
    const library: Library = {
      version: 1,
      shelves: [{ id: "gba", title: "GBA", roms: { dir: "ROMs/gba", extensions: ["gba", "zip"], emulator: "retroarch", args: { core: "mgba" } } }],
    };
    expect(romSources(library)).toEqual([{ shelf: "gba", dir: "ROMs/gba", extensions: ["gba", "zip"] }]);
    const [shelf] = buildShelves(library, [], { gba: ["ROMs/gba/Goodboy Galaxy DEMO.zip"] });
    expect(shelf.items).toEqual([
      { kind: "rom", title: "Goodboy Galaxy DEMO", path: "ROMs/gba/Goodboy Galaxy DEMO.zip", emulator: "retroarch", args: { core: "mgba" } },
    ]);
  });
});
