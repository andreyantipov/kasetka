import { Effect, Layer } from "effect";
import { describe, expect, it } from "vitest";
import favorites from "../../../../examples/extensions/favorites/src/index";
import { type Candidate, Host } from "../host/Host";
import { allShelves, store } from "../host/view";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { NativeBridge } from "../shared/native/NativeBridge";

/** The example extensions against the real kernel, with a fake device. */

const memory = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) },
});

const layer = Host.layer.pipe(
  Layer.provideMerge(DeviceConfig.layer),
  Layer.provideMerge(
    NativeBridge.layerTest({
      listApps: () => JSON.stringify([{ package: "org.chess", label: "Chess", category: null, system: false, icon: "" }]),
      readConfig: (name) => (name === "library.json" ? JSON.stringify({ version: 1, shelves: [{ id: "apps", title: "Apps", apps: { rest: true } }] }) : null),
    }),
  ),
);
const run = <A>(f: (host: Host["Service"]) => Effect.Effect<A>) =>
  Effect.runPromise(Effect.gen(function* () { return yield* f(yield* Host); }).pipe(Effect.provide(layer)));
const install = (extension: Candidate["extension"]): Candidate[] => [{ extension, permissions: extension.permissions ?? [], builtin: false }];

const chess = () => (store.get("/library/current/items") as Array<{ label: string; marks: string[] }>).find((i) => i.label === "Chess");
const shelfIds = () => allShelves().map((s) => s.id);

describe("favorites example", () => {
  it("pinning makes an item gold everywhere; unpinning restores it completely, every time", async () => {
    await run((host) =>
      Effect.gen(function* () {
        yield* host.install(install(favorites));
        yield* host.reload;
        store.set("/focus/shelf", "apps");
        expect(chess()?.marks).toEqual([]);

        for (let round = 0; round < 2; round++) {
          yield* host.runAction("favorites/toggle", {});
          expect(chess()?.marks).toEqual(["★"]);
          expect(store.get("/library/marks")).toEqual({ "★": { finish: "gold", filter: "★", order: -1 } });
          expect(shelfIds()).toContain("favorites");
          expect((store.get("/library/current/filters") as Array<{ title: string }> | undefined)?.map((f) => f.title).slice(0, 2)).toEqual(["All", "★"]);

          yield* host.runAction("favorites/toggle", {});
          expect(chess()?.marks).toEqual([]); // no leftover mark: the media goes back to its own plastic
          expect(shelfIds()).not.toContain("favorites"); // empty, so hidden
        }
      }),
    );
  });

});
