import { action, Apps, defineExtension, type Item, itemId, Launch, Library, Shell } from "@kasetka/sdk";
import { Effect } from "effect";
import { z } from "zod";

/** Installed Android apps: drawn as SD cards, started by package name. */
export default defineExtension({
  id: "core.android",
  name: "Android apps",
  permissions: ["launch", "apps", "library", "shell"],
  sources: {
    running: {
      description: "Apps running now (left open, or an emulator with a game in it). Marks them ▶ everywhere, with a Running filter.",
      run: () =>
        Effect.gen(function* () {
          const apps = yield* Apps;
          const running = new Set(yield* apps.running);
          const items: Item[] = (yield* apps.list)
            .filter((a) => running.has(a.package))
            .map((a) => ({ kind: "app", title: a.label, package: a.package, icon: a.icon, platform: "android" }));
          yield* (yield* Library).mark("▶", items.map(itemId), { badge: true, filter: "Running" });
          return items;
        }),
    },
  },
  shelves: [{ id: "running", title: "Running", bar: false, source: { from: "core.android/running" } }],
  platforms: {
    android: {
      title: "Android",
      short: "APP",
      media: {
        width: 1.08,
        height: 1.42,
        depth: 0.07,
        radius: 0.05,
        notch: 0.22,
        shoulder: 0,
        ridges: 0,
        idle: "spin",
        color: "#2b2a31",
        label: { inset: [0.2, 0.07, 0.07, 0.07], background: "var(--k-cart-label)", text: "var(--k-cart-label-fg)", spine: 0, spineColor: "#000" },
      },
    },
  },
  launchers: {
    app: {
      description: "Opens an installed app by package name.",
      launch: (item) =>
        Effect.gen(function* () {
          if (item.kind !== "app") return;
          yield* (yield* Launch).app(item.package);
        }),
    },
  },
  actions: {
    open: action({
      params: z.object({ package: z.string() }),
      description: "Open an app by package name (e.g. from a menu entry).",
      run: (p) => Effect.gen(function* () { yield* (yield* Launch).app(p.package); }),
    }),
    stop: action({
      params: z.object({ package: z.string() }),
      description: "Stop a running app (what it had not saved is lost).",
      run: (p) =>
        Effect.gen(function* () {
          yield* (yield* Apps).stop(p.package);
          yield* (yield* Library).reload;
          yield* (yield* Shell).notify("Stopped");
        }),
    }),
    info: action({
      params: z.object({ package: z.string() }),
      description: "Android's App info screen for a package (storage, permissions, force stop, uninstall).",
      run: (p) =>
        Effect.gen(function* () {
          yield* (yield* Launch).intent({ package: "", action: "android.settings.APPLICATION_DETAILS_SETTINGS", data: `package:${p.package}` });
        }),
    }),
    uninstall: action({
      params: z.object({ package: z.string() }),
      description: "Ask Android to uninstall a package (Android shows its own confirmation).",
      run: (p) =>
        Effect.gen(function* () {
          yield* (yield* Launch).intent({ package: "", action: "android.intent.action.DELETE", data: `package:${p.package}` });
        }),
    }),
  },
  itemMenu: {
    entries: (item) =>
      Effect.gen(function* () {
        if (item.kind !== "app") return [];
        const running = yield* (yield* Apps).running;
        return [
          ...(running.includes(item.package) ? [{ title: "Stop", action: "core.android/stop", params: { package: item.package } }] : []),
          { title: "App info", action: "core.android/info", params: { package: item.package } },
          { title: "Uninstall…", action: "core.android/uninstall", params: { package: item.package } },
        ];
      }),
  },
  menu: [{ section: "System", title: "Android settings", action: "core.android/open", params: { package: "com.android.settings" } }],
});
