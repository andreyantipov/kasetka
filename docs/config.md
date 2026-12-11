# On-device configuration

Everything kasetka knows lives in `/sdcard/kasetka/`, readable and editable by people, the CLI and agents.

| File | Contents |
|---|---|
| `library.json` | Shelves and the games on them (`Library` in `packages/schema`) |
| `settings.json` | UI preferences (planned) |

The launcher reloads these files when it comes back to the foreground.

## library.json

Rules that build the shelves; the bundled default is `apps/web/src/host/library.json`. A shelf gets items from
any mix of `items` (explicit), `apps` (installed apps by `include` list, declared `category`, or the `rest`)
and `roms` (files in a folder, started via an emulator). Empty shelves are hidden; `hide` drops packages everywhere.

```json
{
  "version": 1,
  "hide": ["com.adups.fota"],
  "shelves": [
    { "id": "games", "title": "Games", "apps": { "include": ["is.xyz.vcmi"], "category": ["game"] } },
    { "id": "gba", "title": "GBA", "roms": { "dir": "ROMs/gba", "extensions": ["gba", "zip"], "emulator": "retroarch", "args": { "core": "mgba" } } },
    { "id": "apps", "title": "Apps", "apps": { "rest": true, "system": false } },
    { "id": "system", "title": "System", "apps": { "rest": true } }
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
