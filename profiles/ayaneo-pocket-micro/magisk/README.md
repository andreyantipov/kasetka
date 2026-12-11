# kasetka-shell (Magisk module)

Keeps the screen to kasetka or the running game: `qemu.hw.mainkeys=1` removes the navigation bar (and with it the
bottom and edge swipe gestures), and at boot it switches to three-button navigation and turns off the shade.
The device keeps hardware Back and the AYA buttons (kasetka's KeyService).

Install: `kasetka profile-push` (zips and installs it, then asks for a reboot). Remove: Magisk app → Modules, or
`adb shell su -c 'touch /data/adb/modules/kasetka-shell/remove'` and reboot.
