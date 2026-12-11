import { action, defineExtension, Launch } from "@kasetka/sdk";
import { Effect } from "effect";
import { z } from "zod";

/** Installed Android apps: drawn as SD cards, started by package name. */
export default defineExtension({
  id: "core.android",
  name: "Android apps",
  permissions: ["launch"],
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
  },
  menu: [{ section: "System", title: "Android settings", action: "core.android/open", params: { package: "com.android.settings" } }],
});
