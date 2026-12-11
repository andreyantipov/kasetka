import { defineExtension } from "@kasetka/sdk";
import home from "./home.json";
import { Carousel } from "./widgets/carousel";
import { HintBar, Pill } from "./widgets/hints";
import { Corner, Row, Screen, Text } from "./widgets/layout";
import { MenuBar } from "./widgets/menu-bar";
import { ShelfTabs } from "./widgets/shelf-tabs";
import { Battery, Clock } from "./widgets/status";

/** The launcher's look: every widget the home screen uses, and the home screen itself. */
export default defineExtension({
  id: "core.ui",
  name: "Core UI",
  widgets: { Screen, Row, Corner, Text, Pill, HintBar, Clock, Battery, MenuBar, ShelfTabs, Carousel },
  screens: { home },
});
