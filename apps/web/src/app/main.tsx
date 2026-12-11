import type { Spec } from "@json-render/core";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { Effect, Option } from "effect";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import { Theme } from "../features/theme/Theme";
import { reload } from "../features/shelf-navigation/actions";
import { store } from "../features/shelf-navigation/store";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { installPad } from "../shared/input/pad";
import "./index.css";
import { handlers, registry } from "./registry";
import { runtime } from "./runtime";
import defaultHome from "./screens/home.json";

/** A screen spec on the device (/sdcard/kasetka/ui/<name>.json) wins over the bundled one. */
const screen = (name: string, fallback: Spec) =>
  Effect.gen(function* () {
    const config = yield* DeviceConfig;
    return Option.getOrElse(yield* config.read<Spec>(`ui/${name}.json`), () => fallback);
  });

const boot = Effect.gen(function* () {
  yield* reload; // building the runtime has already applied the theme
  const home = yield* screen("home", defaultHome as Spec);
  installPad();
  // Coming back from a game: pick up anything an agent or the CLI changed meanwhile.
  window.kasetka = {
    ...window.kasetka,
    onResume: () =>
      void runtime.runPromise(
        Effect.gen(function* () {
          yield* (yield* Theme).reload;
          yield* reload;
        }),
      ),
  };
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <JSONUIProvider registry={registry} store={store} handlers={handlers(() => undefined, () => store.getSnapshot())}>
        <Renderer spec={home} registry={registry} />
      </JSONUIProvider>
    </StrictMode>,
  );
});

runtime.runPromise(boot).catch((e) => console.error("kasetka: boot failed", e));
