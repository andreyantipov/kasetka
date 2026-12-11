import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { z } from "zod";
import { Carousel } from "../widgets/carousel";
import { HintBar, Pill } from "../widgets/hints";
import { Corner, Row, Screen, Text } from "../widgets/layout";
import { MenuBar } from "../widgets/menu-bar";
import { ShelfTabs } from "../widgets/shelf-tabs";
import { Battery, Clock } from "../widgets/status";

/** Every widget the specs can use, by the name specs refer to it with. */
export const widgets = { Screen, Row, Corner, Text, Pill, HintBar, Clock, Battery, MenuBar, ShelfTabs, Carousel };

/**
 * The kasetka catalog: the only place UI building blocks are defined in code.
 * Screens are JSON specs composed from these (app/screens, overridable from /sdcard/kasetka/ui),
 * so layout, wording, controls and look change without a rebuild — by a person or an agent.
 */
export const catalog = defineCatalog(schema, {
  components: {
    Screen: Screen.definition,
    Row: Row.definition,
    Corner: Corner.definition,
    Text: Text.definition,
    Pill: Pill.definition,
    HintBar: HintBar.definition,
    Clock: Clock.definition,
    Battery: Battery.definition,
    MenuBar: MenuBar.definition,
    ShelfTabs: ShelfTabs.definition,
    Carousel: Carousel.definition,
  },
  actions: {
    moveItem: { params: z.object({ delta: z.number() }), description: "Move the selection within the current shelf by delta." },
    moveShelf: { params: z.object({ delta: z.number() }), description: "Switch to the previous (-1) or next (+1) shelf." },
    launchSelected: { params: z.object({}), description: "Start the selected game or app." },
    openShelf: { params: z.object({ id: z.string() }), description: "Jump to the shelf with this id (e.g. a button that opens Apps or System)." },
    reload: { params: z.object({}), description: "Re-read library and UI files from the device." },
  },
});
