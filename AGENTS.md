# Working on kasetka (for AI agents)

## Build and run
- Enter the dev shell: `nix develop`. It provides node, pnpm, JDK 17, the Android SDK and adb.
- `pnpm dev` runs the UI in a browser with a mocked native bridge (`apps/web/src/shared/native/mock.ts`).
- `pnpm build:apk` builds `apps/web` into `apps/android/app/src/main/assets/web` and then the debug APK.
- `pnpm install:device` installs it on the device adb is connected to.

## Setting up a user's device
- Prefer the CLI (`apps/cli`) over raw adb, and extend it when a step is missing, so the next agent can reuse it.
- Configuration is plain JSON under `/sdcard/kasetka/` (types: `packages/schema`, format: `docs/config.md`).
  Edit those files; do not reach into app-private storage.
- Ask before anything destructive on the user's device (uninstalls, wiping data, flashing).

## Code
- The UI only talks to Android through the `NativeBridge` service (`apps/web/src/shared/native/NativeBridge.ts`)
  ↔ `apps/android/.../bridge/Bridge.kt`; change both sides together.
- All input goes through `apps/web/src/shared/input/pad.ts`; every screen must work with a gamepad alone.

## UI is data
- Screens are json-render specs: bundled defaults in `apps/web/src/app/screens/*.json`, overridden on the device by
  `/sdcard/kasetka/ui/<screen>.json`. Theme colors/fonts: `theme.json` (bundled `features/theme/theme.json` + `/sdcard/kasetka/theme.json`).
- Only widgets (`apps/web/src/widgets/*`, assembled in `app/catalog.ts` and `app/registry.tsx`) are code.
  To change layout, wording, controls or look, edit a spec, not code. Add a catalog component only when no
  combination of existing ones can express it.
- Gamepad buttons arrive as events on the `Screen` root; map them to actions in the spec's `on` field.
- State paths for specs: `/view/shelves`, `/view/items`, `/view/index`, `/view/current/label`, `/ui/shelf` (see `src/features/shelf-navigation/store.ts`).

## Frontend structure (apps/web/src)
Layers import downward only — `app → widgets → features → shared` (enforced by `src/architecture.test.ts`):
- `shared/` — no product logic: `native/NativeBridge` (Effect service over Android, with a mock and a test layer),
  `config/DeviceConfig` (JSON files under /sdcard/kasetka), `input/pad`, `ui/` primitives and the `widget()` helper.
- `features/<name>/` — one capability each: `model.ts` (pure functions, unit-tested), an Effect service
  (`Context.Service` + `static layer`) for its side effects, and its bundled JSON defaults.
  `library` (shelves from rules + apps + ROM folders), `launch` (apps and ROM intents), `theme`,
  `shelf-navigation` (the json-render store and spec actions as Effects).
- `widgets/<name>/` — catalog entries: zod props + description + React component, built with `widget()`.
  A widget may use features and shared, not other widgets.
- `app/` — composition only: `runtime.ts` (layers → `ManagedRuntime`), `catalog.ts`, `registry.tsx`
  (actions run on the runtime), `screens/*.json`, `main.tsx`.
- Effect 4: write services with `Context.Service`, functions with `Effect.fn`, errors as `Schema.TaggedError`;
  docs ship in `node_modules/effect/AGENTS.md`. Test services by providing `NativeBridge.layerTest(...)`.
