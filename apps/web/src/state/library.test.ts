import type { AndroidApp, Library } from "@kasetka/schema";
import { beforeEach, describe, expect, it, vi } from "vitest";

const device = vi.hoisted(() => ({
  apps: [] as AndroidApp[],
  files: {} as Record<string, string[]>,
}));

vi.mock("../bridge", () => ({
  listApps: () => device.apps,
  listFiles: (dir: string) => device.files[dir] ?? [],
  readConfig: () => null,
}));

const { buildShelves, romIntent } = await import("./library");

const app = (pkg: string, extra: Partial<AndroidApp> = {}): AndroidApp => ({
  package: pkg,
  label: pkg.split(".").pop()!,
  category: null,
  system: false,
  icon: "",
  ...extra,
});

const ids = (library: Library) =>
  Object.fromEntries(buildShelves(library).map((s) => [s.id, s.items.map((i) => (i.kind === "app" ? i.package : i.path))]));

describe("buildShelves", () => {
  beforeEach(() => {
    device.apps = [
      app("com.game.one", { category: "game" }),
      app("org.chess"),
      app("com.android.settings", { system: true }),
      app("com.vendor.junk"),
    ];
    device.files = {};
  });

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

  it("turns ROM files into items titled by file name", () => {
    device.files["ROMs/gba"] = ["ROMs/gba/Goodboy Galaxy DEMO.zip"];
    const [shelf] = buildShelves({
      version: 1,
      shelves: [{ id: "gba", title: "GBA", roms: { dir: "ROMs/gba", extensions: ["gba", "zip"], emulator: "retroarch", args: { core: "mgba" } } }],
    });
    expect(shelf.items).toEqual([
      { kind: "rom", title: "Goodboy Galaxy DEMO", path: "ROMs/gba/Goodboy Galaxy DEMO.zip", emulator: "retroarch", args: { core: "mgba" } },
    ]);
  });
});

describe("romIntent", () => {
  const emulators = {
    retroarch: {
      title: "RetroArch",
      intent: {
        package: "com.retroarch.aarch64",
        extras: { ROM: "{absPath}", LIBRETRO: "/cores/{core}_libretro_android.so", KEEP: 1 },
        data: "{uri}",
      },
    },
  };

  it("fills path, uri and args placeholders", () => {
    const intent = romIntent(emulators as never, {
      kind: "rom",
      title: "A B",
      path: "ROMs/gb/A B.gb",
      emulator: "retroarch",
      args: { core: "gambatte" },
    });
    expect(intent?.extras).toEqual({
      ROM: "/storage/emulated/0/ROMs/gb/A B.gb",
      LIBRETRO: "/cores/gambatte_libretro_android.so",
      KEEP: 1,
    });
    expect(intent?.data).toBe("file:///storage/emulated/0/ROMs/gb/A%20B.gb");
  });

  it("returns null for an unknown emulator", () => {
    expect(romIntent({}, { kind: "rom", title: "x", path: "x.gb", emulator: "nope" })).toBeNull();
  });
});
