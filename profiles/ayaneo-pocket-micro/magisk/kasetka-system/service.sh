#!/system/bin/sh
# Runs at every boot (Magisk late_start service). kasetka installs games itself from its store, without Google's
# Play Protect / package verifier dialogs ("App scan recommended", uploading the APK to Google), so turn them off
# again on each boot in case Play services switched them back on.
until [ "$(getprop sys.boot_completed)" = "1" ]; do sleep 2; done
settings put global package_verifier_enable 0
settings put global verifier_verify_adb_installs 0
settings put global package_verifier_user_consent -1
settings put global upload_apk_enable 0
