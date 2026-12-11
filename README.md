# kasetka

A game launcher for Android handhelds that you — or your AI agent — can set up end to end.

Your emulator games and your native Android games sit on the same shelf, as physical-looking
cartridges and discs. Android itself stays out of the way: kasetka is the home screen.

> **Status:** early scaffolding. Nothing to install yet.

## Why another launcher

Every frontend is configured by clicking through menus on a small screen. kasetka keeps its whole
configuration in plain files on the device (`/sdcard/kasetka/`) and ships a CLI and agent
instructions, so "install Heroes 3 and put it next to my GBA games" is something you can ask an AI
agent to do over adb — see [AGENTS.md](AGENTS.md).

## Layout

| Path | What |
|---|---|
| `apps/android` | Kotlin shell: home-screen activity, full-screen WebView, native bridge, gamepad forwarding |
| `apps/web` | The interface: React + Vite, screens as [json-render](https://json-render.dev) JSON specs, 3D via React Three Fiber, [UI SDK](https://ui-sdk.dev) behaviors, Panda CSS; builds into the Android assets |
| `apps/cli` | `kasetka` CLI over adb, for people and agents |
| `packages/schema` | Types of the on-device config files |
| `packages/emulators` | How to launch each emulator |
| `skills/kasetka` | Skill for Claude Code |

## Develop

```sh
nix develop          # or: direnv allow
pnpm install
pnpm dev             # UI in your browser, with a mock library (arrows + Enter)
pnpm build:apk       # web build → Android assets → debug APK
pnpm install:device  # adb install
```

## License

[MIT](LICENSE)

## Extensions

The launcher is a small kernel plus extensions — widgets, shelf sources, launchers, actions, themes — built with
[`@kasetka/sdk`](packages/sdk) on [Effect](https://effect.website). See [docs/extensions.md](docs/extensions.md) and
[examples/extensions/favorites](examples/extensions/favorites).
