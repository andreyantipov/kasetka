# Working on kasetka (for AI agents)

## Language

Everything in this repo is English: code, comments, docs, UI strings, profile notes, commit messages. The user
talks to agents in Russian: translate what they say into English here, never paste it.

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
- Screens are json-render specs: layouts are extensions' `home` screens (default `extensions/core-carousel/home.json`), chosen in the menu or by ui.json, overridden on the device by
  `/sdcard/kasetka/ui/<screen>.json`. Theme colors/fonts: `theme.json` (themes contributed by extensions, e.g. `extensions/core-themes`, picked and overridden by `/sdcard/kasetka/theme.json`).
- Only widgets (contributed by extensions, e.g. `extensions/core-ui/widgets/*`) are code.
  To change layout, wording, controls or look, edit a spec, not code. Add a catalog component only when no
  combination of existing ones can express it.
- Gamepad buttons arrive as events on the `Screen` root; map them to actions in the spec's `on` field.
- State paths for specs: `paths` in `@kasetka/sdk` (`/library/current/items`, `/library/current/index`, `/focus/shelf`, …), kept by `src/host/view.ts`.

## Frontend structure (apps/web/src)
The shell is a kernel plus extensions (docs/extensions.md). Allowed imports, enforced by `src/architecture.test.ts`:
- `shared/` — no product logic: `native/NativeBridge` (Effect service over Android, with mock and test layers),
  `config/DeviceConfig`, `input/pad` (a press goes to the top screen only), `input/gestures` (touch → gesture events), `theme.ts` (CSS-variable helpers; also hands the palette and tokens to the overlay and the native cards). Look: one set of tokens and base components in `packages/sdk` (`tokens.ts`, `components.tsx`) for the launcher, the overlay and the native cards — see docs/extensions.md, "Look".
- `host/` — the kernel, knows no particular extension: `Host` (install with capabilities, library from sources and
  artwork, launches, actions, the `kasetka/*` navigation actions, screens and home), `view.ts` (the state contract
  layouts bind to: /library, /focus, /menu, /nav, /notices, /battery, /bluetooth, /wifi), `battery`, `radios` (publishes /bluetooth and /wifi, the Radios capability), `Theme`, `loader`, `ui`, pure `shelves.ts`.
- `extensions/<id>/` — built-ins, using `@kasetka/sdk` and `shared/` only: core.ui (bar, menu, primitives),
  core.carousel (default layout), core.android (apps as SD cards), core.roms (consoles: platforms + ROM sources),
  core.covers (covers), core.themes.
- `app/` — composition: `builtins.ts`, `runtime.ts` (layers → `ManagedRuntime`), `main.tsx` (home + screen stack).
- New behaviour goes into an extension (new or existing), not into host. Extend `@kasetka/sdk` when an extension
  needs something the API lacks, and keep it small and documented.
- Effect 4: services with `Context.Service`, functions with `Effect.fn`, errors as `Schema.TaggedError`, get a service
  with `yield* Tag`; docs ship in `node_modules/effect/AGENTS.md`. Test with `NativeBridge.layerTest(...)`.

## Device profiles

`profiles/<device>/` holds each device's setup (config, extensions, Android settings) and, in its README, what the
device is and the UX decisions made from using it. Read it before changing the UI for that device; record new
decisions there.
