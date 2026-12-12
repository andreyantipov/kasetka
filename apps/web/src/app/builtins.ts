import type { Extension } from "@kasetka/sdk";
import coreAndroid from "../extensions/core-android";
import coreCarousel from "../extensions/core-carousel";
import coreCovers from "../extensions/core-covers";
import coreRoms from "../extensions/core-roms";
import coreSettings from "../extensions/core-settings";
import coreStore from "../extensions/core-store";
import coreThemes from "../extensions/core-themes";
import coreUi from "../extensions/core-ui";
import type { Candidate } from "../host/Host";

/** The shell itself, as extensions. Installed before third-party ones, so they win name clashes. */
const extensions: Extension[] = [coreUi, coreCarousel, coreAndroid, coreRoms, coreCovers, coreThemes, coreStore, coreSettings];

export const builtins: Candidate[] = extensions.map((extension) => ({
  extension,
  permissions: extension.permissions ?? [],
  builtin: true,
}));
