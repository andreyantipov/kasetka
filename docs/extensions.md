# Extensions

kasetka is a small kernel plus extensions. Everything you see — widgets, the home screen, navigation,
launching apps, ROM folders and emulators, themes — is a built-in extension (`apps/web/src/extensions/`),
written against the same public API as third-party ones: [`@kasetka/sdk`](../packages/sdk).

## How the pieces fit

- **Kernel** (`apps/web/src/host`): installs extensions with their capabilities, builds the library (shelves from
  library.json + extension sources, covers from artwork providers, platforms), keeps focus and the screen stack,
  runs actions and launches. It has a few navigation actions of its own under `kasetka/` (below) and no look.
- **Layouts** are extensions with a screen named `home`: `core.carousel` (3D media) and, as a third-party example,
  [`grid`](../examples/extensions/grid). The menu lists every installed layout; `/sdcard/kasetka/ui.json`
  (`{ "home": "grid/home" }`) can pin one. A layout only reads the state contract below and triggers actions.
- **Platforms** give items their look: `core.roms` contributes Game Boy (cartridge with a cut corner and grip
  ridges), GBC, GBA (wide, stepped shoulders) and PS1 (case with a spine); `core.android` makes apps SD cards.
  Add a console by contributing a platform with its `media` and a source that tags items with its id.
- **Covers**: an item's `cover` comes from `artwork` providers (`core.covers`: images in
  `/sdcard/kasetka/covers/<platform>/<game>.png` or next to the ROM, and on request libretro-thumbnails art);
  without one, layouts draw a generated cover (`paintLabel` in the SDK), the same for the same title every time.

## Anatomy

```ts
import { action, defineExtension, Library, Shell, Storage } from "@kasetka/sdk";

export default defineExtension({
  id: "favorites",
  name: "Favorites",
  permissions: ["library", "shell"],
  sources:  { items: { description: "…", run: (params) => Effect<Item[]> } },
  shelves:  [{ id: "favorites", title: "★", source: { from: "favorites/items" } }],
  actions:  { toggle: action({ params: z.object({}), description: "…", run: () => Effect<void> }) },
  menu:     [{ section: "Library", title: "★ Favorites", action: "kasetka/openShelf", params: { id: "favorites" } }],
  bindings: { x: { action: "favorites/toggle" } },
});
```

Contribution points:

| key | what | referenced as |
|---|---|---|
| `widgets` | json-render components (zod props + React) | `"type": "Name"` in screen specs |
| `screens` | screen specs; `home` makes it a layout, others open over home (`kasetka/open`) | `"<id>/<name>"` |
| `sources` | produce shelf items (`Effect<Item[]>`) | `"source"`/`"sources": [{ "from": "<id>/<name>", "params": … }]` in library.json |
| `shelves` | default shelves (`bar: false` = menu only) | appended unless library.json has that id |
| `platforms` | names + `media` (shape, size, colors, label area) | an item's `platform` |
| `artwork` | covers for items (`itemId → url`) | applied after every reload |
| `launchers` | start items of a kind: `app`, `rom`, or a custom item `type` | by item |
| `actions` | things specs, buttons and menu entries trigger; params validated by zod | `"<id>/<name>"` (and bare `"<name>"` if free) |
| `menu` | entries in the logo menu, by section | — |
| `itemMenu` | `entries(item)`: options for the focused item (Y or a long press) | one section per extension |
| `bindings` | default button or gesture → action on the home screen (any layout) | only for ones the layout leaves free |
| `themes` | named light/dark palettes; any token becomes `--k-<token>` | `"use": "<name>"` in theme.json |

Kernel actions: `kasetka/step {delta}`, `stepShelf {delta}`, `openShelf {id}`, `launch`, `reload`, `open {screen}`,
`back`, `setHome {screen}`.

## Input: buttons, touch, gestures

One vocabulary for every input. Screen roots (`Screen`, `Overlay`) emit each gamepad button and each gesture as an
event of the same name — `swipeLeft`, `swipeRight`, `swipeUp`, `swipeDown`, `longPress` — and specs bind them with `on`.
Taps go to what was tapped: tabs, the logo (menu), menu entries, an item (focus it; tap again to start it), and
hints (tapping "☰ Menu" presses Start). An element that handles its own drags marks it with
`data-gesture-owner="x" | "y"` (the carousel owns sideways drags, a scrolling grid vertical ones), and the screen then
leaves swipes along that axis alone. The screen turns off browser panning (`touch-action: none`); scrolling areas
opt back in with `touch-action: pan-y`. There is no top-edge pull: in full screen Android keeps that edge for its shade.

Marks: `Library.mark(mark, itemIds, style?)` puts a mark (e.g. "★") on exactly those items; layouts get it as
`ItemView.marks`, and the style at `/library/marks`: `finish` ("gold" | "silver" | "clear") changes the media itself
(the carousel makes a metal shell, the grid a metal frame), `badge` draws the glyph on the label (the default when
there is no finish). Call it from a source so it follows reloads; favorites makes pinned games gold cartridges.

Platform filter: a shelf mixing platforms publishes `/library/current/filters` (All, Android, GB…) and the active one at
`/focus/filter` (writable); `kasetka/stepFilter {delta}` and `kasetka/setFilter {platform}` change it, the core.ui
`FilterBar` widget shows it. Carousel: ▲/▼ (or L2/R2), grid: L2/R2, or tap a chip. Focus is remembered per filter.

Search: the same everywhere — X or the Search chip leading the `FilterBar` run `kasetka/search`; ▲ from the first
filter (`kasetka/stepFilter {searchAbove: true}`) focuses the chip (`/focus/search`), where A searches and ▼ goes back. On a shelf drawn by its own screen (Shelf.screen) that
runs the screen extension's `search` action (core.store/search); otherwise core.ui/search opens a keyboard over the
shelf and `kasetka/setQuery {text}` filters it by title as you type (`/library/current/query`); closing keeps it.

Defaults in the carousel: drag sideways to browse, swipe up/down for the next/previous shelf, long press (or Y) =
the item's options. Built-in options: Play/Open (kernel), App info and Uninstall (core.android), Open the emulator
(core.roms), Find cover (core.covers), Add to/Remove from ★ (favorites example).

## State contract (for layouts)

`paths` in the SDK; types `ItemView`, `ShelfView`, `CurrentShelf`, `MenuSection`, `Notice`.

| path | value |
|---|---|
| `/library/bar`, `/library/shelves` | shelves in the bar / all of them |
| `/library/current` | the open shelf: `items`, `index` (focus), `item` |
| `/library/platforms` | platform id → `{ title, short, media }` |
| `/focus/shelf` | open shelf id (writable: bind tabs with `$bindState`) |
| `/focus/index` | focused item index (writable: a tapped item binds it with `$bindState`) |
| `/menu/sections`, `/nav/overlay`, `/nav/menu` | the menu; whether a screen is open over home; whether that is the main menu |
| `/notices` | notifications on screen now (Shell.notify: text, or title/tone/icon/ttl/key) |
| `/battery` | `{ level, charging }`, or null where the platform does not report it |
| `/bluetooth` | `{ available, enabled, scanning, devices: [{ address, name, kind, paired, pairing, connected }] }` |
| `/wifi` | `{ available, enabled, connected, networks: [{ ssid, level, secure, saved, connected }] }` |
| `/ext/<id>/…` | each extension's own UI state (the `State` capability) |

## Capabilities

Effects run with only the services the extension was granted — a service that was not granted is
simply not in its context, so the effect fails (and the shell logs it) instead of reaching it.

| permission | service | gives |
|---|---|---|
| — | `Storage` | key/value storage private to the extension |
| — | `State` | read UI state; write under `/ext/<id>/` |
| `apps` | `Apps` | installed apps |
| `files` | `Files` | listing files on shared storage; image URLs |
| `launch` | `Launch` | starting apps and Android intents |
| `config` | `Config` | JSON files under /sdcard/kasetka |
| `library` | `Library` | shelves, platforms, focus, launching, reload |
| `shell` | `Shell` | running actions, opening screens, switching layout, notices |
| `net` | `Net` | HTTPS GET; downloads only into `kasetka/covers/` or `kasetka/data/<id>/` |
| `radios` | `Radios` | Bluetooth and Wi-Fi: switching, searching, pairing, connecting, joining networks (some need kasetka as a system app) |

For third-party extensions the manifest's `permissions` is authoritative, not the code.
Caveat: extensions share the page's JavaScript realm, so capabilities are a contract, not yet a sandbox;
isolating third-party code (worker/iframe + RPC) is the next step before any public catalog.

## Build and install

See [`examples/extensions/favorites`](../examples/extensions/favorites) and [`examples/extensions/grid`](../examples/extensions/grid) (a whole layout):

```sh
cd examples/extensions/favorites
pnpm build                    # vite + @kasetka/sdk/vite → dist/index.js (react, effect, zod, sdk stay external)
pnpm install:device           # = kasetka ext . → /sdcard/kasetka/extensions/favorites/{manifest.json,index.js}
```

`manifest.json`:

```json
{ "id": "favorites", "name": "Favorites", "version": "0.2.0", "main": "index.js", "permissions": ["library", "shell"] }
```

The launcher loads every `/sdcard/kasetka/extensions/<id>/manifest.json` at start. Disable one (built-ins too)
with `/sdcard/kasetka/extensions.json`: `{ "disabled": ["favorites"] }`. `kasetka ext-list`, `kasetka ext-remove <id>`.

## Icons

`Icon` from `@kasetka/sdk` draws a Phosphor icon by name (`<Icon name="play" weight="fill" />`); `iconName` is its
zod enum for widget props, so a spec can name an icon as data. Only the icons listed in `packages/sdk/src/icon.tsx`
are bundled — add a line there to use another.

## Look: tokens and base components

Every surface kasetka draws — launcher widgets, the in-game menu (`overlay.html`), the native cards over games — is
built from one set of parts, so none invents its own look:

- **Palette**: the theme's colors as `--k-<name>` CSS variables. Besides the launcher's own (`bg`, `fg`, `accent`,
  `bar`, `pill`, `pill-dark`…) every palette has `good`, `warn`, `critical` (notice and gauge tones; info is the
  accent) and `on-accent` (text on the accent); `paletteDefaults` fills in any a theme leaves out.
- **Tokens** (`tokens` in `@kasetka/sdk`): layout grid, gaps, radii, type sizes, motion — as CSS variables
  (`--k-space-md`, `--k-radius-lg`, `--k-text-body`, `--k-motion-base`…) after `applyTokens()`.
- **Components**: `Surface` (panels: `glass` or `solid`), `SectionLabel`, `Divider`, `ListRow`, `Tile`, `Slider`,
  `Thumb`, `ToastCard`, `ButtonHint`, plus `Pill`, `Badge`, `Icon`, `Logo`. One focus style everywhere: the accent
  with `on-accent` text (`focusStyle`). Widgets should compose these rather than style their own panels and rows.
- **Native cards** (toasts and the volume card over games) are drawn to match `ToastCard`: the launcher sends its
  palette and tokens to the native side whenever it paints a theme (`KasetkaNative.setTheme`), and they use the
  same font (Space Mono, bundled as TTF).
