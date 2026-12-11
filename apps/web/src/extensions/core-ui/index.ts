import { action, defineExtension, Library, type MenuSection, paths, Shell, State } from "@kasetka/sdk";
import { Effect, Option } from "effect";
import { z } from "zod";
import itemMenu from "./item-menu.json";
import menu from "./menu.json";
import { FilterBar } from "./widgets/filter-bar";
import { FooterBar, HintBar, Pill } from "./widgets/hints";
import { Corner, Row, Screen, Text } from "./widgets/layout";
import { Menu, Notice, Overlay } from "./widgets/menu";
import { MenuBar } from "./widgets/menu-bar";
import { ShelfTabs } from "./widgets/shelf-tabs";
import { Battery, Clock } from "./widgets/status";

/** The two menus: the main one (logo / Start) and the focused item's options (Y / long press). */
const MENUS = {
  main: { sections: paths.menu, index: "menu" },
  item: { sections: "/ext/core.ui/item/sections", index: "itemIndex" },
} as const;
const which = z.object({ menu: z.enum(["main", "item"]).default("main") });

const entries = (menu: keyof typeof MENUS) =>
  Effect.gen(function* () {
    const sections = (yield* (yield* State).read<MenuSection[]>(MENUS[menu].sections)) ?? [];
    return sections.flatMap((s) => s.entries);
  });
const index = (menu: keyof typeof MENUS) =>
  Effect.gen(function* () {
    return (yield* (yield* State).read<number>(`/ext/core.ui/${MENUS[menu].index}`)) ?? 0;
  });
const setIndex = (menu: keyof typeof MENUS, i: number) =>
  Effect.gen(function* () {
    yield* (yield* State).write(MENUS[menu].index, i);
  });

/** The building blocks every layout uses (bar, pills, hints, status, menus), and the menu screens. */
export default defineExtension({
  id: "core.ui",
  name: "Core UI",
  permissions: ["shell", "library"],
  widgets: { Screen, Row, Corner, Text, Pill, HintBar, Clock, Battery, MenuBar, ShelfTabs, FilterBar, FooterBar, Overlay, Menu, Notice },
  screens: { menu, itemMenu },
  actions: {
    itemMenu: action({
      params: z.object({}),
      description: "Open the options of the focused item (what extensions offer for it: play, pin, app info…).",
      run: () =>
        Effect.gen(function* () {
          const library = yield* Library;
          const focused = yield* library.focused;
          if (Option.isNone(focused)) return;
          const state = yield* State;
          yield* state.write("item", { title: focused.value.title, sections: yield* library.itemMenu(focused.value) });
          yield* setIndex("item", 0);
          yield* (yield* Shell).open("core.ui/itemMenu");
        }),
    }),
    menuMove: action({
      params: which.extend({ delta: z.number() }),
      description: "Move the highlight in a menu (main or item).",
      run: ({ delta, menu }) =>
        Effect.gen(function* () {
          const all = yield* entries(menu);
          if (all.length === 0) return;
          // Wraps around: down from the last entry goes to the first.
          yield* setIndex(menu, ((((yield* index(menu)) + delta) % all.length) + all.length) % all.length);
        }),
    }),
    menuActivate: action({
      params: which,
      description: "Close a menu and run its highlighted entry.",
      run: ({ menu }) =>
        Effect.gen(function* () {
          const entry = (yield* entries(menu))[yield* index(menu)];
          const shell = yield* Shell;
          yield* setIndex(menu, 0);
          yield* shell.back;
          if (entry) yield* shell.run(entry.action, entry.params ?? {});
        }),
    }),
    menuClose: action({
      params: which,
      description: "Close a menu.",
      run: ({ menu }) =>
        Effect.gen(function* () {
          yield* setIndex(menu, 0);
          yield* (yield* Shell).back;
        }),
    }),
  },
});
