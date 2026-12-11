import type { Extension } from "@kasetka/sdk";
import type { Candidate } from "../host/Host";
import coreAndroid from "../extensions/core-android";
import coreRoms from "../extensions/core-roms";
import coreShell from "../extensions/core-shell";
import coreThemes from "../extensions/core-themes";
import coreUi from "../extensions/core-ui";

/** The shell itself, as extensions. Installed before third-party ones, so they win name clashes. */
const extensions: Extension[] = [coreUi, coreShell, coreAndroid, coreRoms, coreThemes];

export const builtins: Candidate[] = extensions.map((extension) => ({
  extension,
  permissions: extension.permissions ?? [],
  builtin: true,
}));
