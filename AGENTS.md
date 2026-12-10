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
