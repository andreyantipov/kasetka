import type { Spec } from "@json-render/core";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { Effect } from "effect";
import { StrictMode, useMemo, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import { Host, type Installed } from "../host/Host";
import { filterDisabled, loadExternal } from "../host/loader";
import { Theme } from "../host/Theme";
import { applyBindings, buildUi } from "../host/ui";
import { nav, store } from "../host/view";
import { installPad } from "../shared/input/pad";
import { builtins } from "./builtins";
import "./index.css";
import { runtime } from "./runtime";

/** Home (the chosen layout) with any open screens (the menu) stacked over it. */
function Screens({ screens, installed, registry }: { screens: Readonly<Record<string, unknown>>; installed: ReadonlyArray<Installed>; registry: never }) {
  const { home, stack } = useSyncExternalStore(store.subscribe, nav);
  const homeSpec = useMemo(() => (screens[home] ? applyBindings(screens[home] as Spec, installed) : null), [home, screens, installed]);
  if (!homeSpec) return <p style={{ padding: 24 }}>No layout installed.</p>;
  return (
    <>
      <Renderer key={home} spec={homeSpec} registry={registry} />
      {stack.map((name) => (screens[name] ? <Renderer key={name} spec={screens[name] as Spec} registry={registry} /> : null))}
    </>
  );
}

const boot = Effect.gen(function* () {
  const host = yield* Host;
  const theme = yield* Theme;

  yield* host.install(yield* filterDisabled([...builtins, ...(yield* loadExternal)]));
  yield* theme.reload;
  yield* host.reload;

  const installed = yield* host.installed;
  const screens = yield* host.screens;
  const ui = buildUi(installed, (name, params) => runtime.runPromise(host.runAction(name, params)));

  installPad();
  // Coming back from a game: pick up anything an agent or the CLI changed meanwhile.
  window.kasetka = {
    ...window.kasetka,
    onResume: () => void runtime.runPromise(Effect.andThen(theme.reload, host.reload)),
  };
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <JSONUIProvider registry={ui.registry} store={store} handlers={ui.handlers(() => undefined, () => store.getSnapshot())}>
        <Screens screens={screens} installed={installed} registry={ui.registry as never} />
      </JSONUIProvider>
    </StrictMode>,
  );
});

runtime.runPromise(boot).catch((e) => console.error("kasetka: boot failed", e));
