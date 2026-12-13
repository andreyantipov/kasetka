# On-device configuration

Everything kasetka knows lives in `/sdcard/kasetka/`, readable and editable by people, the CLI and agents.

| File | Contents |
|---|---|
| `library.json` | Shelves and the games on them (`Library` in `packages/schema`) |
| `settings.json` | UI preferences (planned) |

The launcher reloads these files when it comes back to the foreground.

A device's setup (these files, its extensions, its Android settings) is kept in git as a profile: see
[profiles/](../profiles/README.md). `kasetka setup` installs the launcher and applies the profile matching the device.

## library.json

Rules that build the shelves; the bundled default is `apps/web/src/host/library.json`. A shelf gets items from
any mix of `items` (explicit), `apps` (installed apps by `include` list, declared `category`, or the `rest`),
`roms` (files in a folder) and `source`/`sources` (extensions, e.g. `core.roms/all` = every console in systems.json).
Specific app filters match on every shelf that asks, so a game can be under Games and Android. `"bar": false` keeps
a shelf out of the top bar; it is then in the menu. Empty shelves are hidden; `hide` drops packages everywhere.
`"screen": "<extension>/<name>"` shows a shelf with that screen instead of the layout (the Store does this).

```json
{
  "version": 1,
  "hide": ["com.adups.fota"],
  "shelves": [
    { "id": "games", "title": "Games", "apps": { "include": ["is.xyz.vcmi"], "category": ["game"] }, "sources": [{ "from": "core.roms/all" }] },
    { "id": "apps", "title": "Apps", "apps": { "rest": true, "system": false } },
    { "id": "system", "title": "System", "apps": { "rest": true } },
    { "id": "gba", "title": "Game Boy Advance", "bar": false, "source": { "from": "core.roms/system", "params": { "id": "gba" } } }
  ]
}
```

## emulators.json

Android intent templates, merged over `apps/web/src/extensions/core-roms/emulators.json` by key. Placeholders: `{path}`
(relative to /sdcard), `{absPath}`, `{uri}`, plus the ROM source's `args`.

## theme.json

```json
{ "use": "kasetka", "mode": "system", "light": { "bg": "#dcdbe6" }, "dark": { "bg": "#16151b" } }
```

`use` picks a theme contributed by an extension (default `kasetka`). `mode` is `system` (follow the Android dark-mode switch), `light` or `dark`. Each palette
becomes CSS variables `--k-<name>`; specs can use them anywhere a color goes, e.g. the
cartridge `"color": "var(--k-cart)"`. A device file only needs the keys it changes.

## ui/*.json

Screen specs (layout, components, button bindings); see AGENTS.md.

## extensions/, extensions.json

Third-party extensions live in `extensions/<id>/` (manifest.json + bundle); `extensions.json` can disable any,
built-ins included: `{ "disabled": ["favorites"] }`. See docs/extensions.md.

## store.json

Where the Store tab (`core.store`) finds its store: `{ "api": "https://…/" }`, the root of a store API (`/v1/front`
for the front page — featured game, genres, rows —, `/v1/search?q=…`, and per game `/v1/covers/<id>` and
`/v1/games/<id>/file`). The tab is a screen of its own: Search and the genres on top, then the rows; a game's page has
Get, which downloads the file into that console's ROM folder from systems.json (`core.roms/install`), so the game
shows up in Games; a game with a `package` (platform `android`) is an APK, installed through Android's installer.
Once a game is on the device its page has Play, Show in Games and Delete. Without the file the tab says where to put it. On the desktop,
`localStorage["kasetka:config:store.json"]` stands in for the file.

## ui.json, systems.json, covers/

- `ui.json`: `{ "home": "grid/home" }` pins the home layout (otherwise the one last picked in the menu).
- `systems.json`: consoles merged over the bundled ones by key (`apps/web/src/extensions/core-roms/systems.json`):
  title, short name, libretro name, `media` (the cartridge/case shape) and `roms` (dir, extensions, emulator, args).
- `covers/<platform>/<game file name>.png` (or an image next to the ROM with the same name): a game's cover.
  Menu → Covers → Download missing covers fills this folder from libretro-thumbnails.
