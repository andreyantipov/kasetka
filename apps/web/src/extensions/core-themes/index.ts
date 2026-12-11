import { defineExtension } from "@kasetka/sdk";
import kasetka from "./kasetka.json";

/** The default look. theme.json on the device picks a theme with "use" and can override single tokens. */
export default defineExtension({
  id: "core.themes",
  name: "Themes",
  themes: { kasetka },
});
