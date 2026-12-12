# kasetka-system (Magisk module)

Makes kasetka a privileged system app without touching the system partition: Magisk overlays
`/system/priv-app/Kasetka/Kasetka.apk` (the APK is added when the module is zipped, see profile.json) and the
allow-list of its privileged permissions. Updates installed with `adb install -r` stay privileged (same signature).

As a system app kasetka sees which apps are really open (REAL_GET_TASKS) and runs Bluetooth from its Settings
(BLUETOOTH_PRIVILEGED: switching it, pairing without Android's dialog, connecting and forgetting devices). Without the module it still works as a
regular app, with "open" meaning what it started (the menu's Device section shows which mode it is in).

**Keep the allow-list in step with the manifest**: this device enforces it, and a privileged permission missing
here stops Android from booting. If that ever happens: hold Volume Down while booting (Magisk safe mode disables
modules), or `adb shell su -c 'touch /data/adb/modules/kasetka-system/remove'` and reboot.
