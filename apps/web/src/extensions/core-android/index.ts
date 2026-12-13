import { action, Apps, defineExtension, type Item, itemId, Launch, Library, Shell } from "@kasetka/sdk";
import { Effect, Option } from "effect";
import { z } from "zod";

/** Installed Android apps: drawn as SD cards, started by package name. */
export default defineExtension({
  id: "core.android",
  name: "Android apps",
  permissions: ["launch", "apps", "library", "shell"],
  // Open apps are exact only as a system app; as a regular app it falls back to what kasetka started.
  sources: {
    running: {
      description: "Apps and games left open (started from kasetka and not stopped). Marks them ▶ everywhere, with a Running filter.",
      run: () =>
        Effect.gen(function* () {
          const apps = yield* Apps;
          const running = yield* apps.running;
          const pkgs = new Set(running.map((r) => r.package));
          // Marks go on what was started (a ROM in its emulator) and on the app itself.
          yield* (yield* Library).mark("▶", [...running.map((r) => r.item), ...running.map((r) => `app:${r.package}`)], { badge: false, verb: "Resume", filter: "Running" });
          return (yield* apps.list)
            .filter((a) => pkgs.has(a.package))
            .map((a): Item => ({ kind: "app", title: a.label, package: a.package, icon: a.icon, platform: "android" }));
        }),
    },
  },
  shelves: [{ id: "running", title: "Running", bar: false, source: { from: "core.android/running" } }],
  platforms: {
    android: {
      title: "Android",
      short: "Android",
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
      params: z.object({ package: z.string(), title: z.string().default("") }),
      description: "Uninstall a package after kasetka's own confirm dialog (kasetka uninstalls it itself, no Android dialog).",
      run: (p) =>
        Effect.gen(function* () {
          const label = p.title || ((yield* (yield* Apps).list).find((a) => a.package === p.package)?.label ?? p.package);
          yield* (yield* Shell).run("core.ui/confirm", {
            title: `Delete ${label}?`,
            text: "It will be removed from this device, with its data.",
            confirm: "Delete",
            action: "core.android/remove",
            params: { package: p.package, title: label },
          });
        }),
    }),
    remove: action({
      params: z.object({ package: z.string(), title: z.string().default("") }),
      description: "Uninstall a package right away (no dialog; use core.android/uninstall to ask first).",
      run: (p) =>
        Effect.gen(function* () {
          const shell = yield* Shell;
          const gone = yield* (yield* Apps).uninstall(p.package).pipe(Effect.option);
          yield* (yield* Library).reload;
          const title = p.title || p.package;
          yield* shell.notify(Option.isSome(gone) ? { tone: "info", icon: "✓", title, text: "Deleted" } : { tone: "warn", icon: "!", title, text: "Couldn't delete" });
        }),
    }),
  },
  itemMenu: {
    entries: (item) =>
      Effect.gen(function* () {
        // Stop whatever the item is running in: the app itself, or the emulator a ROM was started in.
        const running = (yield* (yield* Apps).running).find((r) => r.item === itemId(item) || (item.kind === "app" && r.package === item.package));
        return [
          ...(running ? [{ title: "Stop", action: "core.android/stop", params: { package: running.package } }] : []),
          ...(item.kind === "app"
            ? [
                { title: "App info", action: "core.android/info", params: { package: item.package } },
                { title: "Delete…", action: "core.android/uninstall", params: { package: item.package, title: item.title } },
              ]
            : []),
        ];
      }),
  },
  menu: [{ section: "System", title: "Android settings", action: "core.android/open", params: { package: "com.android.settings" } }],
});
