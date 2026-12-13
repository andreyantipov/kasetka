import { action, defineExtension, Library, type MenuSection, paths, Shell, State } from "@kasetka/sdk";
import { Effect, Option } from "effect";
import { z } from "zod";
import confirmScreen from "./confirm.json";
import itemMenu from "./item-menu.json";
import menu from "./menu.json";
import { FilterBar } from "./widgets/filter-bar";
import { FooterBar, HintBar, Pill } from "./widgets/hints";
import { Corner, Row, Screen, Text } from "./widgets/layout";
import { Confirm, Menu, Notice, Overlay } from "./widgets/menu";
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
  widgets: { Screen, Row, Corner, Text, Pill, HintBar, Clock, Battery, MenuBar, ShelfTabs, FilterBar, FooterBar, Overlay, Menu, Notice, Confirm },
  screens: { menu, itemMenu, confirm: confirmScreen },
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
    confirm: action({
      params: z.object({
        title: z.string(),
        text: z.string().default(""),
        /** The red button's label ("Delete"). */
        confirm: z.string().default("Delete"),
        action: z.string(),
        params: z.record(z.string(), z.unknown()).default({}),
      }),
      description: "Ask before something destructive: a dialog with Cancel (focused first) and a red confirm button that runs `action`.",
      run: (p) =>
        Effect.gen(function* () {
          const state = yield* State;
          yield* state.write("confirm", p);
          yield* state.write("confirmIndex", 0);
          yield* (yield* Shell).open("core.ui/confirm");
        }),
    }),
    confirmMove: action({
      params: z.object({ to: z.number() }),
      description: "Focus Cancel (0) or the confirm button (1) in the confirm dialog.",
      run: ({ to }) => Effect.flatMap(State, (s) => s.write("confirmIndex", to === 1 ? 1 : 0)),
    }),
    confirmPick: action({
      params: z.object({}),
      description: "Close the confirm dialog; run its action if the confirm button is focused.",
      run: () =>
        Effect.gen(function* () {
          const state = yield* State;
          const at = (yield* state.read<number>("/ext/core.ui/confirmIndex")) ?? 0;
          const p = yield* state.read<{ action: string; params: Record<string, unknown> }>("/ext/core.ui/confirm");
          const shell = yield* Shell;
          yield* shell.back;
          if (at === 1 && p) yield* shell.run(p.action, p.params ?? {});
        }),
    }),
    confirmClose: action({
      params: z.object({}),
      description: "Close the confirm dialog without doing anything.",
      run: () => Effect.flatMap(Shell, (s) => s.back),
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
