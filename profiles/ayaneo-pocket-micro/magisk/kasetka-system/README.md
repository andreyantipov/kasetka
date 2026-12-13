# kasetka-system (Magisk module)

Makes kasetka a privileged system app without touching the system partition: Magisk overlays
`/system/priv-app/Kasetka/Kasetka.apk` (the APK is added when the module is zipped, see profile.json) and the
allow-list of its privileged permissions. Updates installed with `adb install -r` stay privileged (same signature).

As a system app kasetka sees which apps are really open (REAL_GET_TASKS) and runs Bluetooth from its Settings
(BLUETOOTH_PRIVILEGED: switching it, pairing without Android's dialog, connecting and forgetting devices), and the
Store installs and uninstalls games without Android's dialogs (INSTALL_PACKAGES, DELETE_PACKAGES). Without the module it still works as a
regular app, with "open" meaning what it started (the menu's Device section shows which mode it is in).

`service.sh` runs at every boot and turns Google's Play Protect / package verifier off (kasetka's store installs
games itself, without "App scan recommended" or uploads of the APK to Google).

**A new privileged permission needs the module's APK updated too**: Android grants an updated system app only
the privileged permissions its system-image copy also requests, so after adding one to the manifest, put the new
APK into the module (`/data/adb/modules/kasetka-system/system/priv-app/Kasetka/Kasetka.apk`, mode 644, context
`u:object_r:system_file:s0`) as well as installing it, then reboot. `adb install -r` alone leaves it
`granted=false`.

**Keep the allow-list in step with the manifest**: this device enforces it, and a privileged permission missing
here stops Android from booting. If that ever happens: hold Volume Down while booting (Magisk safe mode disables
modules), or `adb shell su -c 'touch /data/adb/modules/kasetka-system/remove'` and reboot.
