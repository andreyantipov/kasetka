import { action, defineExtension, Shell } from "@kasetka/sdk";
import { Effect, Option } from "effect";
import { z } from "zod";

const delta = z.object({ delta: z.number() });

/** Runs `f` with the Shell capability. */
const withShell = <E>(f: (shell: Shell["Service"]) => Effect.Effect<void, E>) =>
  Effect.gen(function* () {
    yield* f(yield* Shell);
  });

/** Moving around the shelves and starting things: the actions the home screen binds its buttons to. */
export default defineExtension({
  id: "core.shell",
  name: "Navigation",
  permissions: ["shell"],
  actions: {
    moveItem: action({
      params: delta,
      description: "Move the selection within the current shelf by delta.",
      run: ({ delta }) => withShell((shell) => shell.moveItem(delta)),
    }),
    moveShelf: action({
      params: delta,
      description: "Switch to the previous (-1) or next (+1) shelf.",
      run: ({ delta }) => withShell((shell) => shell.moveShelf(delta)),
    }),
    openShelf: action({
      params: z.object({ id: z.string() }),
      description: "Jump to the shelf with this id (e.g. a button that opens Apps or System).",
      run: ({ id }) => withShell((shell) => shell.openShelf(id)),
    }),
    launchSelected: action({
      params: z.object({}),
      description: "Start the selected game or app.",
      run: () =>
        Effect.gen(function* () {
          const shell = yield* Shell;
          const item = yield* shell.selected;
          if (Option.isSome(item)) yield* shell.launch(item.value);
        }),
    }),
    reload: action({
      params: z.object({}),
      description: "Re-read the library, extensions' sources and theme from the device.",
      run: () => withShell((shell) => shell.reload),
    }),
  },
});
