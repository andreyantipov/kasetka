import type { Spec } from "@json-render/core";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { readConfig } from "./bridge";
import { handlers, registry } from "./catalog/registry";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import "./index.css";
import { installPad } from "./input/pad";
import defaultHome from "./specs/home.json";
import { load, store } from "./state/store";
import { applyTheme } from "./theme";

/** A screen spec on the device (/sdcard/kasetka/ui/<name>.json) wins over the bundled one. */
function screen(name: string, fallback: Spec): Spec {
  return readConfig<Spec>(`ui/${name}.json`) ?? fallback;
}

applyTheme();
load();
installPad();

// Coming back from a game: pick up anything an agent or the CLI changed meanwhile.
window.kasetka = { ...window.kasetka, onResume: () => { applyTheme(); load(); } };

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <JSONUIProvider registry={registry} store={store} handlers={handlers(() => undefined, () => store.getSnapshot())}>
      <Renderer spec={screen("home", defaultHome as Spec)} registry={registry} />
    </JSONUIProvider>
  </StrictMode>,
);
