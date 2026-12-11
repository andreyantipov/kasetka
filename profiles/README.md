# Device profiles

A profile is everything kasetka needs on one kind of device, kept in git so a setup is never lost:

- `profile.json` — name, which device it is for (`match` on `ro.product.manufacturer` / `ro.product.model`),
  the extensions to install, and the Android settings the device needs (each with why).
- `kasetka/` — the launcher's config files, placed under `/sdcard/kasetka/` (library.json, theme.json, …).

Personal state stays on the device and out of profiles: favorites, covers, saves, the time zone.

```sh
kasetka profile                 # which profile fits the connected device
kasetka setup                   # install the launcher + apply the matching profile
kasetka profile-push [id]       # apply a profile (config, extensions, Android settings, home app)
kasetka profile-pull [id]       # save the device's current config into profiles/<id>/kasetka/
```

| Profile | Device |
|---|---|
| `ayaneo-pocket-micro` | AYANEO Pocket Micro (default for it: matched automatically) |
