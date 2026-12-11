package app.kasetka.input

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.util.Log
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent
import app.kasetka.MainActivity

/**
 * kasetka's system-wide input, replacing the device maker's overlay: the handheld's own buttons (on AYANEO the
 * AYA keys) bring kasetka to the front from any app and open its menu; and it remembers which app was in front,
 * so the menu can offer to resume or close it.
 *
 * Enabled as an accessibility service (the profile does it over adb: settings secure enabled_accessibility_services).
 */
class KeyService : AccessibilityService() {

    companion object {
        /** The last app other than kasetka that was in front (package name), or null. */
        @Volatile
        var lastApp: String? = null

        /** Key labels of the handheld's own buttons; resolved to key codes by the device's framework. */
        private val SYSTEM_KEYS = listOf("AYA_A", "AYA_B", "AYA_C", "AYA_LC", "AYA_RC")
    }

    private val keys: Map<Int, String> by lazy {
        SYSTEM_KEYS.associateBy { KeyEvent.keyCodeFromString(it) }.filterKeys { it != KeyEvent.KEYCODE_UNKNOWN }
    }

    override fun onServiceConnected() {
        Log.i("kasetka", "KeyService connected; named system keys: $keys, max Android key code ${KeyEvent.getMaxKeyCode()}")
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        // Only real apps (ones with a launcher entry): not kasetka, not the system UI, not input methods.
        if (pkg == packageName || packageManager.getLaunchIntentForPackage(pkg) == null) return
        lastApp = pkg
        app.kasetka.Running.add(this, pkg) // opened some other way (e.g. from a game's own launcher): running too
    }

    override fun onKeyEvent(event: KeyEvent): Boolean {
        // The maker's keys have codes past Android's own (their names aren't always known to KeyEvent).
        val name = keys[event.keyCode]
            ?: if (event.keyCode > KeyEvent.getMaxKeyCode()) KeyEvent.keyCodeToString(event.keyCode) else return false
        if (event.action == KeyEvent.ACTION_UP && event.repeatCount == 0) {
            Log.i("kasetka", "system key $name")
            startActivity(
                Intent(this, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
                    .putExtra(MainActivity.EXTRA_SYSTEM_KEY, name),
            )
        }
        return true // the maker's overlay never sees it
    }

    override fun onInterrupt() {}
}
