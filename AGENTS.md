# Working on kasetka (for AI agents)

## Build and run
- Enter the dev shell: `nix develop`. It provides node, pnpm, JDK 17, the Android SDK and adb.
- `pnpm dev` runs the UI in a browser with a mocked native bridge (`apps/web/src/bridge.ts`).
- `pnpm build:apk` builds `apps/web` into `apps/android/app/src/main/assets/web` and then the debug APK.
- `pnpm install:device` installs it on the device adb is connected to.

## Setting up a user's device
- Prefer the CLI (`apps/cli`) over raw adb, and extend it when a step is missing, so the next agent can reuse it.
- Configuration is plain JSON under `/sdcard/kasetka/` (types: `packages/schema`, format: `docs/config.md`).
  Edit those files; do not reach into app-private storage.
- Ask before anything destructive on the user's device (uninstalls, wiping data, flashing).

## Code
- The UI only talks to Android through `apps/web/src/bridge.ts` ↔ `apps/android/.../bridge/Bridge.kt`;
  change both sides together.
- All input goes through `apps/web/src/input/pad.ts`; every screen must work with a gamepad alone.

## UI is data
- Screens are json-render specs: bundled defaults in `apps/web/src/specs/*.json`, overridden on the device by
  `/sdcard/kasetka/ui/<screen>.json`. Theme colors/fonts: `theme.json` (bundled default + `/sdcard/kasetka/theme.json`).
- Only the catalog (`apps/web/src/catalog/catalog.ts`) and its implementations (`registry.tsx`) are code.
  To change layout, wording, controls or look, edit a spec, not code. Add a catalog component only when no
  combination of existing ones can express it.
- Gamepad buttons arrive as events on the `Screen` root; map them to actions in the spec's `on` field.
- State paths for specs: `/view/shelves`, `/view/items`, `/view/index`, `/view/current/label`, `/ui/shelf` (see `src/state/store.ts`).
