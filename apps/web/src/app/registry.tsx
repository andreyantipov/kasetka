import { defineRegistry } from "@json-render/react";
import type { Effect } from "effect";
import * as nav from "../features/shelf-navigation/actions";
import { catalog, widgets } from "./catalog";
import { runtime } from "./runtime";

type AppServices = typeof runtime extends { runPromise: (e: Effect.Effect<any, any, infer R>) => any } ? R : never;
const run = (effect: Effect.Effect<void, never, AppServices>) => runtime.runPromise(effect);

export const { registry, handlers } = defineRegistry(catalog, {
  components: {
    Screen: widgets.Screen.component,
    Row: widgets.Row.component,
    Corner: widgets.Corner.component,
    Text: widgets.Text.component,
    Pill: widgets.Pill.component,
    HintBar: widgets.HintBar.component,
    Clock: widgets.Clock.component,
    Battery: widgets.Battery.component,
    MenuBar: widgets.MenuBar.component,
    ShelfTabs: widgets.ShelfTabs.component,
    Carousel: widgets.Carousel.component,
  },
  actions: {
    moveItem: (p) => run(nav.moveItem(Number(p?.delta ?? 0))),
    moveShelf: (p) => run(nav.moveShelf(Number(p?.delta ?? 0))),
    openShelf: (p) => run(nav.openShelf(String(p?.id ?? ""))),
    launchSelected: () => run(nav.launchSelected),
    reload: () => run(nav.reload),
  },
});
