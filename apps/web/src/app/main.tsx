import type { Spec } from "@json-render/core";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { Effect, Option } from "effect";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import { Host } from "../host/Host";
import { filterDisabled, loadExternal } from "../host/loader";
import { store } from "../host/store";
import { Theme } from "../host/Theme";
import { applyBindings, buildUi, findScreen } from "../host/ui";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { installPad } from "../shared/input/pad";
import { builtins } from "./builtins";
import "./index.css";
import { runtime } from "./runtime";

const boot = Effect.gen(function* () {
  const host = yield* Host;
  const theme = yield* Theme;
  const config = yield* DeviceConfig;

  yield* host.install(yield* filterDisabled([...builtins, ...(yield* loadExternal)]));
  yield* theme.reload;
  yield* host.reload;

  const installed = yield* host.installed;
  // A screen spec on the device (/sdcard/kasetka/ui/home.json) wins over the one extensions contribute.
  const custom = yield* config.read<Spec>("ui/home.json");
  const home = Option.getOrElse(custom, () => findScreen(installed, "home"));
  if (!home) return yield* Effect.logError("no extension contributes a home screen");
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
        <Renderer spec={applyBindings(home, installed)} registry={ui.registry} />
      </JSONUIProvider>
    </StrictMode>,
  );
});

runtime.runPromise(boot).catch((e) => console.error("kasetka: boot failed", e));
