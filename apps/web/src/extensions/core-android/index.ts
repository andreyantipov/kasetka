import { defineExtension, Launch } from "@kasetka/sdk";
import { Effect } from "effect";

/** Starts installed Android apps. */
export default defineExtension({
  id: "core.android",
  name: "Android apps",
  permissions: ["launch"],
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
});
