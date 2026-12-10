# On-device configuration

Everything kasetka knows lives in `/sdcard/kasetka/`, readable and editable by people, the CLI and agents.

| File | Contents |
|---|---|
| `library.json` | Shelves and the games on them (`Library` in `packages/schema`) |
| `settings.json` | UI preferences (planned) |

The launcher reloads these files when it comes back to the foreground.
