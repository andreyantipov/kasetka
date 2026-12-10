---
name: kasetka
description: Set up the kasetka launcher on an Android handheld over adb — install it, make it the home screen, add emulator ROMs and Android games to its shelves.
---

# kasetka device setup

1. Check the device: `kasetka doctor` (adb must list it; Wi-Fi adb works too).
2. Install and make it the home screen: `kasetka install`, then `kasetka set-home`.
3. Add games by editing `/sdcard/kasetka/library.json` (schema in `packages/schema`), then relaunch.
4. Confirm the result on the device (screenshot) before reporting success.
