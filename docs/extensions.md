# Extensions

kasetka is a small kernel plus extensions. Everything you see — widgets, the home screen, navigation,
launching apps, ROM folders and emulators, themes — is a built-in extension (`apps/web/src/extensions/`),
written against the same public API as third-party ones: [`@kasetka/sdk`](../packages/sdk).

## Anatomy

```ts
import { action, defineExtension, Shell, Storage } from "@kasetka/sdk";
import { Effect } from "effect";
import { z } from "zod";

export default defineExtension({
  id: "favorites",
  name: "Favorites",
  permissions: ["shell"],
  sources:  { items: { description: "…", run: (params) => Effect<Item[]> } },
  shelves:  [{ id: "favorites", title: "★", source: { from: "favorites/items" } }],
  actions:  { toggle: action({ params: z.object({}), description: "…", run: () => Effect<void> }) },
  bindings: { x: { action: "favorites/toggle" } },
});
```

Contribution points:

| key | what | referenced as |
|---|---|---|
| `widgets` | json-render components (zod props + React) | `"type": "Name"` in screen specs |
| `screens` | screen specs (`home`) | first extension wins; `/sdcard/kasetka/ui/home.json` overrides |
| `sources` | produce shelf items (`Effect<Item[]>`) | `"source": { "from": "<id>/<name>", "params": … }` in library.json |
| `shelves` | default shelves | appended unless library.json has that id |
| `launchers` | start items of a kind: `app`, `rom`, or a custom item `type` | by item |
| `actions` | things specs and buttons trigger; params validated by zod | `"<id>/<name>"` (and bare `"<name>"` if free) |
| `bindings` | default button → action on the home screen | only for buttons the screen leaves free |
| `themes` | named light/dark palettes | `"use": "<name>"` in theme.json |

## Capabilities

Effects run with only the services the extension was granted — a service that was not granted is
simply not in its context, so the effect fails (and the shell logs it) instead of reaching it.

| permission | service | gives |
|---|---|---|
| — | `Storage` | key/value storage private to the extension |
| `apps` | `Apps` | installed apps |
| `files` | `Files` | listing files on shared storage |
| `launch` | `Launch` | starting apps and Android intents |
| `config` | `Config` | JSON files under /sdcard/kasetka |
| `shell` | `Shell` | selection, navigation, launching items, reloading shelves |

For third-party extensions the manifest's `permissions` is authoritative, not the code.
Caveat: extensions share the page's JavaScript realm, so capabilities are a contract, not yet a sandbox;
isolating third-party code (worker/iframe + RPC) is the next step before any public catalog.

## Build and install

See [`examples/extensions/favorites`](../examples/extensions/favorites):

```sh
cd examples/extensions/favorites
pnpm build                    # vite + @kasetka/sdk/vite → dist/index.js (react, effect, zod, sdk stay external)
pnpm install:device           # = kasetka ext . → /sdcard/kasetka/extensions/favorites/{manifest.json,index.js}
```

`manifest.json`:

```json
{ "id": "favorites", "name": "Favorites", "version": "0.1.0", "main": "index.js", "permissions": ["shell"] }
```

The launcher loads every `/sdcard/kasetka/extensions/<id>/manifest.json` at start. Disable one (built-ins too)
with `/sdcard/kasetka/extensions.json`: `{ "disabled": ["favorites"] }`. `kasetka ext-list`, `kasetka ext-remove <id>`.
