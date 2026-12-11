import { action, defineExtension, type MenuSection, paths, Shell, State } from "@kasetka/sdk";
import { Effect } from "effect";
import { z } from "zod";
import menu from "./menu.json";
import { HintBar, Pill } from "./widgets/hints";
import { Corner, Row, Screen, Text } from "./widgets/layout";
import { Menu, Notice, Overlay } from "./widgets/menu";
import { MenuBar } from "./widgets/menu-bar";
import { ShelfTabs } from "./widgets/shelf-tabs";
import { Battery, Clock } from "./widgets/status";

const INDEX = "menu";

const entries = Effect.gen(function* () {
  const sections = (yield* (yield* State).read<MenuSection[]>(paths.menu)) ?? [];
  return sections.flatMap((s) => s.entries);
});
const index = Effect.gen(function* () {
  return (yield* (yield* State).read<number>(`/ext/core.ui/${INDEX}`)) ?? 0;
});
const setIndex = (i: number) => Effect.gen(function* () { yield* (yield* State).write(INDEX, i); });

/** The building blocks every layout uses (bar, pills, hints, status, the menu), and the menu screen itself. */
export default defineExtension({
  id: "core.ui",
  name: "Core UI",
  permissions: ["shell"],
  widgets: { Screen, Row, Corner, Text, Pill, HintBar, Clock, Battery, MenuBar, ShelfTabs, Overlay, Menu, Notice },
  screens: { menu },
  actions: {
    menuMove: action({
      params: z.object({ delta: z.number() }),
      description: "Move the menu highlight.",
      run: ({ delta }) =>
        Effect.gen(function* () {
          const all = yield* entries;
          yield* setIndex(Math.max(0, Math.min(all.length - 1, (yield* index) + delta)));
        }),
    }),
    menuActivate: action({
      params: z.object({}),
      description: "Close the menu and run the highlighted entry.",
      run: () =>
        Effect.gen(function* () {
          const entry = (yield* entries)[yield* index];
          const shell = yield* Shell;
          yield* setIndex(0);
          yield* shell.back;
          if (entry) yield* shell.run(entry.action, entry.params ?? {});
        }),
    }),
    menuClose: action({
      params: z.object({}),
      description: "Close the menu.",
      run: () =>
        Effect.gen(function* () {
          yield* setIndex(0);
          yield* (yield* Shell).back;
        }),
    }),
  },
});
