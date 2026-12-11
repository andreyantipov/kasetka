#!/system/bin/sh
# After boot: three-button navigation (no gestures at all; its bar is hidden by qemu.hw.mainkeys) and no shade.
until [ "$(getprop sys.boot_completed)" = 1 ]; do sleep 2; done
sleep 5
cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton
until cmd statusbar send-disable-flag statusbar-expansion notification-alerts notification-peek system-icons clock notification-icons recents; do sleep 2; done
