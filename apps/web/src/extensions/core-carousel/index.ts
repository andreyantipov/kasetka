import { defineExtension } from "@kasetka/sdk";
import home from "./home.json";
import { Carousel } from "./widget";

/** The default layout: the open shelf as a 3D row of game media, the menu bar on top. */
export default defineExtension({
  id: "core.carousel",
  name: "Carousel",
  widgets: { Carousel },
  screens: { home },
});
