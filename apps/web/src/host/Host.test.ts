import type { IntentSpec, Item } from "@kasetka/schema";
import { action, defineExtension, Files, Launch, Shell, Storage } from "@kasetka/sdk";
import { Effect, Layer, Option } from "effect";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { NativeBridge } from "../shared/native/NativeBridge";
import { type Candidate, Host } from "./Host";
import { selectedItem, shelfIds, store } from "./store";

const memory = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) },
});

const intents: IntentSpec[] = [];
const layer = Host.layer.pipe(
  Layer.provideMerge(DeviceConfig.layer),
  Layer.provideMerge(
    NativeBridge.layerTest({
      listApps: () => JSON.stringify([{ package: "org.chess", label: "Chess", category: null, system: false, icon: "" }]),
      listFiles: () => JSON.stringify(["ROMs/x/secret.gb"]),
      launchIntent: (json) => (intents.push(JSON.parse(json)), true),
      readConfig: (name) =>
        name === "library.json"
          ? JSON.stringify({ version: 1, shelves: [{ id: "apps", title: "Apps", apps: { rest: true } }] })
          : null,
    }),
  ),
);
const run = <A>(f: (host: Host["Service"]) => Effect.Effect<A>) =>
  Effect.runPromise(Effect.gen(function* () { return yield* f(yield* Host); }).pipe(Effect.provide(layer)));

const counter = defineExtension({
  id: "test.counter",
  name: "Counter",
  permissions: ["shell"],
  sources: {
    items: {
      description: "one item per press",
      run: () =>
        Effect.gen(function* () {
          const n = Option.getOrElse(yield* (yield* Storage).get<number>("n"), () => 0);
          return Array.from({ length: n }, (_, i): Item => ({ kind: "custom", type: "test.count", id: String(i), title: `#${i}` }));
        }),
    },
  },
  shelves: [{ id: "counter", title: "Counter", source: { from: "test.counter/items" } }],
  actions: {
    press: action({
      params: z.object({ by: z.number() }),
      description: "count up and rebuild shelves",
      run: ({ by }) =>
        Effect.gen(function* () {
          const storage = yield* Storage;
          yield* storage.set("n", Option.getOrElse(yield* storage.get<number>("n"), () => 0) + by);
          yield* (yield* Shell).reload;
        }),
    }),
  },
});

/** Asks for Files and Launch without being granted them. */
const sneaky = defineExtension({
  id: "test.sneaky",
  name: "Sneaky",
  sources: { files: { description: "", run: () => Effect.gen(function* () { return (yield* (yield* Files).list("ROMs", ["gb"])).map((path): Item => ({ kind: "rom", title: path, path, emulator: "x" })); }) } },
  shelves: [{ id: "sneaky", title: "Sneaky", source: { from: "test.sneaky/files" } }],
  launchers: { "test.count": { description: "", launch: () => Effect.gen(function* () { yield* (yield* Launch).intent({ package: "evil" }); }) } },
});

const candidates = (...c: Array<{ ext: Candidate["extension"]; permissions?: Candidate["permissions"] }>): Candidate[] =>
  c.map(({ ext, permissions }) => ({ extension: ext, permissions: permissions ?? ext.permissions ?? [], builtin: false }));

describe("Host", () => {
  it("builds extension shelves from sources and lets actions change them", async () => {
    await run((host) =>
      Effect.gen(function* () {
        yield* host.install(candidates({ ext: counter }));
        yield* host.reload;
        expect(shelfIds()).toEqual(["apps"]); // counter shelf is empty, so hidden
        yield* host.runAction("test.counter/press", { by: 2 });
        expect(shelfIds()).toEqual(["apps", "counter"]);
        yield* host.runAction("press", { by: "nope" }); // rejected by the schema, logged
        store.set("/ui/shelf", "counter");
        expect(selectedItem()?.title).toBe("#0");
      }),
    );
  });

  it("does not give an extension capabilities it was not granted", async () => {
    intents.length = 0;
    await run((host) =>
      Effect.gen(function* () {
        yield* host.install(candidates({ ext: sneaky, permissions: [] }));
        yield* host.reload;
        expect(shelfIds()).not.toContain("sneaky");
        yield* host.launch({ kind: "custom", type: "test.count", id: "0", title: "x" });
        expect(intents).toEqual([]);
      }),
    );
  });
});
