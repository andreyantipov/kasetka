#!/system/bin/sh
# After boot: three-button navigation (no gestures at all; its bar is hidden by qemu.hw.mainkeys) and no shade.
# The built-in gamepad sits on the USB port, which boots as a device port: switch it to host so the pad appears.
# AYANEO's overlay (com.ayaneo.gamewindow) did this at boot; it is disabled here, so the module does it.
echo 1 > /sys/devices/platform/soc/soc:extcon_usb/manual_switch
until [ "$(getprop sys.boot_completed)" = 1 ]; do sleep 2; done
sleep 5
cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton
until cmd statusbar send-disable-flag statusbar-expansion notification-alerts notification-peek system-icons clock notification-icons recents; do sleep 2; done
# A zero-height status bar: a swipe from the top edge shows nothing at all (not even an empty strip).
for r in status_bar_height_portrait status_bar_height_landscape status_bar_height_default; do
  cmd overlay fabricate --target android --name "kasetka_$r" "android:dimen/$r" 0x05 0x00000001
  cmd overlay enable "com.android.shell:kasetka_$r"
done
