import { action, type BluetoothState, defineExtension, type Item, paths, Radios, Shell, State, type WifiState } from "@kasetka/sdk";
import { Effect } from "effect";
import { z } from "zod";
import { glyphs } from "./glyphs";
import { isSpecial, keyAt, keyboardOf, type Kind, type KeyState, type Op, rowsOf, typed } from "./rows";
import { Keyboard, SettingsList } from "./widgets";

/**
 * Settings, inside kasetka instead of Android's settings app: a Settings tab whose cards open pages over home.
 * Bluetooth (switch, search, pair, connect, disconnect, forget) and Wi-Fi (switch, networks, join with an on-screen
 * keyboard, forget). The radios come from the Radios capability; their state is published at /bluetooth and /wifi.
 */
const PAGES = { bluetooth: "Bluetooth", wifi: "Wi-Fi" } as const;
const kind = z.enum(["bluetooth", "wifi"]);
const FRESH_KEY: KeyState = { row: 1, col: 0, shift: false, symbols: false };

/** The page's spec: a list over a dimmed home; the buttons drive the actions below. */
const page = (k: Kind) => {
  const run = (name: string, params: Record<string, unknown> = {}) => ({ action: `core.settings/${name}`, params: { kind: k, ...params } });
  return {
    root: "overlay",
    elements: {
      overlay: {
        type: "Overlay",
        props: { dim: 0.35 },
        children: ["list"],
        on: {
          up: run("move", { delta: -1 }),
          down: run("move", { delta: 1 }),
          l1: run("move", { delta: -5 }),
          r1: run("move", { delta: 5 }),
          a: run("press", { button: "a" }),
          x: run("press", { button: "x" }),
          b: run("close"),
          start: run("close"),
          dismiss: run("close"),
          swipeDown: run("close"),
        },
      },
      list: {
        type: "SettingsList",
        props: { kind: k, title: PAGES[k], bluetooth: { $state: paths.bluetooth }, wifi: { $state: paths.wifi }, index: { $bindState: `/ext/core.settings/${k}` } },
        on: { select: run("press", { button: "a" }) },
      },
    },
  };
};

/** The on-screen keyboard for a Wi-Fi password. */
const password = (() => {
  const run = (name: string, params: Record<string, unknown> = {}) => ({ action: `core.settings/${name}`, params });
  return {
    root: "overlay",
    elements: {
      overlay: {
        type: "Overlay",
        props: { dim: 0.45 },
        children: ["keyboard"],
        on: {
          up: run("keyMove", { rows: -1, cols: 0 }),
          down: run("keyMove", { rows: 1, cols: 0 }),
          left: run("keyMove", { rows: 0, cols: -1 }),
          right: run("keyMove", { rows: 0, cols: 1 }),
          a: run("keyPress"),
          x: run("keyDelete"),
          y: run("keyShift"),
          start: run("keyDone"),
          b: run("keyCancel"),
          dismiss: run("keyCancel"),
        },
      },
      keyboard: {
        type: "Keyboard",
        props: {
          title: { $state: "/ext/core.settings/joinTitle" },
          text: { $bindState: "/ext/core.settings/password" },
          key: { $bindState: "/ext/core.settings/key" },
          secret: false,
        },
        on: { press: run("keyPress") },
      },
    },
  };
})();

/** A card's picture: the Phosphor glyph, drawn in the label's text color, as an image URL. */
const glyphUrl = (paths: ReadonlyArray<string>): string => {
  let color = "#22222a";
  try {
    color = getComputedStyle(document.documentElement).getPropertyValue("--k-cart-label-fg").trim() || color;
  } catch {}
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -40 336 336" width="256" height="256">${paths.map((d) => `<path fill="${color}" d="${d}"/>`).join("")}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

const card = (id: Kind): Item => ({ kind: "custom", type: "setting", id, title: PAGES[id], platform: "settings", icon: glyphUrl(glyphs[id]) });

// ---- what the actions share ----

const radiosNow = Effect.gen(function* () {
  const state = yield* State;
  return {
    bluetooth: yield* state.read<BluetoothState>(paths.bluetooth),
    wifi: yield* state.read<WifiState>(paths.wifi),
  };
});
const rowsNow = (k: Kind) => Effect.map(radiosNow, (r) => rowsOf(k, r.bluetooth, r.wifi));
const indexOf = (k: Kind) => Effect.flatMap(State, (s) => s.read<number>(`/ext/core.settings/${k}`));
const readKey = Effect.flatMap(State, (s) => s.read<KeyState>("/ext/core.settings/key"));
const readText = Effect.flatMap(State, (s) => s.read<string>("/ext/core.settings/password"));
const write = (key: string, value: unknown) => Effect.flatMap(State, (s) => s.write(key, value));

/** Says why something did not happen; most refusals are operations Android keeps for system apps. */
const refused = (what: string, system: boolean) =>
  Effect.flatMap(Shell, (shell) =>
    shell.notify({
      tone: "warn",
      icon: "!",
      title: `Could not ${what}`,
      text: system ? "Android allows it only to a system app (restart after updating kasetka's module)" : "Android refused it",
    }),
  );

const runOp = (op: Op) =>
  Effect.gen(function* () {
    const radios = yield* Radios;
    const shell = yield* Shell;
    switch (op.op) {
      case "bluetoothEnable":
        if (!(yield* radios.bluetoothEnable(op.on))) yield* refused(op.on ? "turn Bluetooth on" : "turn Bluetooth off", true);
        return;
      case "bluetoothScan":
        if (!(yield* radios.bluetoothScan(true))) yield* refused("search for devices", false);
        return;
      case "bluetoothPair":
        if (!(yield* radios.bluetoothPair(op.address))) yield* refused(`pair with ${op.name}`, false);
        return;
      case "bluetoothConnect":
        if (!(yield* radios.bluetoothConnect(op.address))) yield* refused(`connect ${op.name}`, true);
        return;
      case "bluetoothDisconnect":
        if (!(yield* radios.bluetoothDisconnect(op.address))) yield* refused(`disconnect ${op.name}`, true);
        return;
      case "bluetoothForget":
        if (!(yield* radios.bluetoothForget(op.address))) yield* refused(`forget ${op.name}`, true);
        return;
      case "wifiEnable":
        if (!(yield* radios.wifiEnable(op.on))) yield* refused(op.on ? "turn Wi-Fi on" : "turn Wi-Fi off", true);
        return;
      case "wifiScan":
        yield* radios.wifiScan;
        return;
      case "wifiConnect":
        if (yield* radios.wifiConnect(op.ssid, "")) yield* shell.notify({ tone: "info", icon: "…", title: "Joining", text: op.ssid });
        else yield* refused(`join ${op.ssid}`, true);
        return;
      case "wifiPassword":
        yield* write("joinSsid", op.ssid);
        yield* write("joinTitle", `Password for ${op.ssid}`);
        yield* write("password", "");
        yield* write("key", FRESH_KEY);
        yield* shell.open("core.settings/password");
        return;
      case "wifiForget":
        if (!(yield* radios.wifiForget(op.ssid))) yield* refused(`forget ${op.ssid}`, true);
        return;
    }
  });

const typeKey = (key: string, k: KeyState) =>
  Effect.gen(function* () {
    const text = (yield* readText) ?? "";
    if (key === "{shift}") return yield* write("key", { ...k, shift: !k.shift });
    if (key === "{sym}") return yield* write("key", { ...k, symbols: !k.symbols, shift: false });
    if (key === "{del}") return yield* write("password", text.slice(0, -1));
    if (key === "{space}") return yield* write("password", `${text} `);
    if (key === "{done}") return yield* join;
    if (isSpecial(key)) return;
    yield* write("password", text + typed(key, k.shift));
    if (k.shift) yield* write("key", { ...k, shift: false }); // shift is for one letter, like a phone's
  });

const join = Effect.gen(function* () {
  const state = yield* State;
  const ssid = (yield* state.read<string>("/ext/core.settings/joinSsid")) ?? "";
  const text = (yield* readText) ?? "";
  const shell = yield* Shell;
  if (yield* (yield* Radios).wifiConnect(ssid, text)) {
    yield* write("password", "");
    yield* shell.back;
    yield* shell.notify({ tone: "info", icon: "…", title: "Joining", text: ssid });
  } else yield* refused(`join ${ssid}`, true);
});

export default defineExtension({
  id: "core.settings",
  name: "Settings",
  permissions: ["radios", "shell", "library"],
  widgets: { SettingsList, Keyboard },
  screens: { bluetooth: page("bluetooth"), wifi: page("wifi"), password },
  shelves: [{ id: "settings", title: "Settings", bar: true, source: { from: "core.settings/pages" } }],
  sources: {
    pages: {
      description: "The Settings tab: a card per settings page (Bluetooth, Wi-Fi).",
      run: () => Effect.succeed([card("bluetooth"), card("wifi")]),
    },
  },
  platforms: {
    settings: {
      title: "Settings",
      short: "Settings",
      media: {
        width: 1.08,
        height: 1.42,
        depth: 0.07,
        radius: 0.05,
        notch: 0.22,
        shoulder: 0,
        ridges: 0,
        idle: "hover",
        color: "var(--k-cart)",
        label: { inset: [0.2, 0.07, 0.07, 0.07], background: "var(--k-cart-label)", text: "var(--k-cart-label-fg)", spine: 0, spineColor: "var(--k-cart)" },
      },
    },
  },
  launchers: {
    setting: {
      description: "Opens a settings page over home.",
      launch: (item) =>
        Effect.gen(function* () {
          if (item.kind !== "custom") return;
          const k = kind.safeParse(item.id);
          if (!k.success) return;
          yield* write(k.data, 0);
          if (k.data === "wifi") yield* (yield* Radios).wifiScan;
          yield* (yield* Shell).open(`core.settings/${k.data}`);
        }),
    },
  },
  actions: {
    move: action({
      params: z.object({ kind, delta: z.number() }),
      description: "Move the highlight on a settings page, wrapping around.",
      run: ({ kind: k, delta }) =>
        Effect.gen(function* () {
          const n = (yield* rowsNow(k)).length;
          if (!n) return;
          yield* write(k, (((((yield* indexOf(k)) ?? 0) + delta) % n) + n) % n);
        }),
    }),
    press: action({
      params: z.object({ kind, button: z.enum(["a", "x"]) }),
      description: "Do what A (or X) does on the highlighted row of a settings page.",
      run: ({ kind: k, button }) =>
        Effect.gen(function* () {
          const rows = yield* rowsNow(k);
          const row = rows[Math.min(rows.length - 1, (yield* indexOf(k)) ?? 0)];
          const what = row?.[button];
          if (what) yield* runOp(what.run);
        }),
    }),
    close: action({
      params: z.object({ kind }),
      description: "Close a settings page (stops a Bluetooth search).",
      run: ({ kind: k }) =>
        Effect.gen(function* () {
          if (k === "bluetooth" && (yield* radiosNow).bluetooth?.scanning) yield* (yield* Radios).bluetoothScan(false);
          yield* (yield* Shell).back;
        }),
    }),
    keyMove: action({
      params: z.object({ rows: z.number(), cols: z.number() }),
      description: "Move the on-screen keyboard's cursor, wrapping around.",
      run: ({ rows, cols }) =>
        Effect.gen(function* () {
          const k = (yield* readKey) ?? FRESH_KEY;
          const grid = keyboardOf(k);
          const row = (((k.row + rows) % grid.length) + grid.length) % grid.length;
          const len = grid[row].length;
          const col = (((Math.min(k.col, len - 1) + cols) % len) + len) % len;
          yield* write("key", { ...k, row, col });
        }),
    }),
    keyPress: action({
      params: z.object({}),
      description: "Type the highlighted key (shift, symbols, delete, space and done act).",
      run: () =>
        Effect.gen(function* () {
          const k = (yield* readKey) ?? FRESH_KEY;
          yield* typeKey(keyAt(k), k);
        }),
    }),
    keyDelete: action({
      params: z.object({}),
      description: "Delete the last character typed.",
      run: () => Effect.flatMap(readText, (t) => write("password", (t ?? "").slice(0, -1))),
    }),
    keyShift: action({
      params: z.object({}),
      description: "Toggle shift on the on-screen keyboard.",
      run: () => Effect.flatMap(readKey, (k) => write("key", { ...(k ?? FRESH_KEY), shift: !(k ?? FRESH_KEY).shift })),
    }),
    keyDone: action({ params: z.object({}), description: "Join the network with the password typed.", run: () => join }),
    keyCancel: action({
      params: z.object({}),
      description: "Leave the keyboard without joining.",
      run: () =>
        Effect.gen(function* () {
          yield* write("password", "");
          yield* (yield* Shell).back;
        }),
    }),
  },
});
