import { Effect } from "effect";
import { Launcher } from "../launch/Launcher";
import { Library } from "../library/Library";
import { currentEmulators, currentShelf, selectedItem, setLibrary, shelfIds, store } from "./store";

/** Spec actions (catalog `actions`) as Effect programs; app/registry runs them on the app runtime. */

export const moveItem = (delta: number) =>
  Effect.sync(() => store.set("/ui/item", Number(store.get("/ui/item") ?? 0) + delta));

export const moveShelf = (delta: number) =>
  Effect.sync(() => {
    const ids = shelfIds();
    if (ids.length === 0) return;
    const at = Math.max(0, ids.indexOf(currentShelf()?.id ?? ""));
    store.set("/ui/shelf", ids[(at + delta + ids.length) % ids.length]);
  });

export const openShelf = (id: string) =>
  Effect.sync(() => {
    if (shelfIds().includes(id)) store.set("/ui/shelf", id);
  });

/** Re-reads library rules, apps and ROM folders. */
export const reload = Effect.gen(function* () {
  const library = yield* Library;
  setLibrary(yield* library.load);
});

/** Starts the selected item; failures are logged (they reach logcat through the WebView console). */
export const launchSelected = Effect.gen(function* () {
  const item = selectedItem();
  if (!item) return;
  const launcher = yield* Launcher;
  yield* launcher.launch(item, currentEmulators());
}).pipe(
  Effect.catchTags({
    UnknownEmulator: (e) => Effect.logError(`no emulator "${e.emulator}" in emulators.json`),
    LaunchRefused: (e) => Effect.logError(`could not start ${e.target}`),
  }),
);
