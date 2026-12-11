import { Effect, Layer } from "effect";
import { describe, expect, it } from "vitest";
import { DeviceConfig } from "../../shared/config/DeviceConfig";
import { NativeBridge } from "../../shared/native/NativeBridge";
import { Library } from "./Library";

const device = (files: Record<string, string>, roms: Record<string, string[]> = {}) =>
  Library.layer.pipe(
    Layer.provideMerge(DeviceConfig.layer),
    Layer.provideMerge(
      NativeBridge.layerTest({
        listApps: () => JSON.stringify([{ package: "org.chess", label: "Chess", category: null, system: false, icon: "" }]),
        listFiles: (dir) => JSON.stringify(roms[dir] ?? []),
        readConfig: (name) => files[name] ?? null,
      }),
    ),
  );

const load = (layer: Layer.Layer<Library>) => Effect.runPromise(Effect.gen(function* () { return yield* (yield* Library).load; }).pipe(Effect.provide(layer)));

describe("Library service", () => {
  it("uses library.json from the device and scans its ROM folders", async () => {
    const library = { version: 1, shelves: [{ id: "gb", title: "GB", roms: { dir: "ROMs/gb", extensions: ["gb"], emulator: "retroarch" } }] };
    const { shelves } = await load(device({ "library.json": JSON.stringify(library) }, { "ROMs/gb": ["ROMs/gb/Tetris.gb"] }));
    expect(shelves.map((s) => [s.id, s.items.map((i) => i.title)])).toEqual([["gb", ["Tetris"]]]);
  });

  it("falls back to bundled rules when library.json is broken, and merges emulators.json by key", async () => {
    const { shelves, emulators } = await load(
      device({ "library.json": "{ nope", "emulators.json": JSON.stringify({ mine: { title: "Mine", intent: { package: "x" } } }) }),
    );
    expect(shelves.map((s) => s.id)).toContain("apps");
    expect(Object.keys(emulators)).toEqual(expect.arrayContaining(["retroarch", "mine"]));
  });
});
