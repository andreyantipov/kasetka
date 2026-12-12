import type { Spec } from "@json-render/core";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { Effect } from "effect";
import { StrictMode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import { Host, type Installed } from "../host/Host";
import { filterDisabled, loadExternal } from "../host/loader";
import { Theme } from "../host/Theme";
import { applyBindings, buildUi } from "../host/ui";
import { nav, store } from "../host/view";
import { installPad } from "../shared/input/pad";
import { watchBattery } from "../host/battery";
import { watchRadios } from "../host/radios";
import { builtins } from "./builtins";
import "./index.css";
import { applyTokens } from "@kasetka/sdk";
import { runtime } from "./runtime";

applyTokens();

/** How long a closed screen stays to play its exit (matches the k-screen-out animation in index.css). */
const EXIT_MS = 170;

/** Screens over home, including ones just closed and still animating out. */
function useStackWithExits(stack: string[]) {
  const [leaving, setLeaving] = useState<string[]>([]);
  const previous = useRef(stack);
  useEffect(() => {
    const gone = previous.current.filter((s) => !stack.includes(s));
    previous.current = stack;
    if (gone.length === 0) return;
    setLeaving((l) => [...l, ...gone]);
    // Not cancelled on the next change: /nav may be set again right away (same screens, new array), and a
    // cancelled removal left the closed menu on screen for good.
    setTimeout(() => setLeaving((l) => l.filter((s) => !gone.includes(s))), EXIT_MS);
  }, [stack]);
  return [...leaving.filter((s) => !stack.includes(s)).map((name) => ({ name, leaving: true })), ...stack.map((name) => ({ name, leaving: false }))];
}

/** Home (the chosen layout) with any open screens (the menu) stacked over it; screens animate in and out. */
function Screens({ screens, installed, registry }: { screens: Readonly<Record<string, unknown>>; installed: ReadonlyArray<Installed>; registry: never }) {
  const { home, stack } = useSyncExternalStore(store.subscribe, nav);
  const homeSpec = useMemo(() => (screens[home] ? applyBindings(screens[home] as Spec, installed) : null), [home, screens, installed]);
  const layers = useStackWithExits(stack);
  if (!homeSpec) return <p style={{ padding: 24 }}>No layout installed.</p>;
  return (
    <>
      <div key={home} className="k-home">
        <Renderer spec={homeSpec} registry={registry} />
      </div>
      {layers.map(({ name, leaving }) =>
        screens[name] ? (
          // A leaving screen takes no input: `inert` stops pointers, and its Overlay passes pad presses down.
          <div key={name} className="k-screen" data-state={leaving ? "leave" : "enter"} inert={leaving}>
            <Renderer spec={screens[name] as Spec} registry={registry} />
          </div>
        ) : null,
      )}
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
  watchBattery();
  watchRadios();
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
