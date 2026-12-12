package app.kasetka.input

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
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

    private val menu by lazy { GameMenu(this) }

    /** The app in front now (kasetka included), from window changes. */
    private var front: String? = null

    private val toast by lazy { Toast(this) }
    private val volume by lazy { VolumeHud(this) }
    private val alerts = BatteryAlerts()

    /** Battery readings: the alerts are worked out always (so nothing repeats), shown only while a game is in front. */
    private val battery = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
            val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
            if (level < 0) return
            val plugged = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0
            val alert = alerts.next(level * 100 / scale, plugged) ?: return
            if (!MainActivity.onScreen) toast.show(alert.title, alert.text, alert.icon, alert.tone)
        }
    }

    /**
     * Shows a toast over whatever is on screen, for checking the look without a game or a real battery:
     * `adb shell am broadcast -a app.kasetka.TOAST --es title … --es text … --es tone warn`. Only senders holding
     * DUMP (adb's shell does, apps do not) get through.
     */
    private val probe = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val tone = runCatching { Toast.Tone.valueOf((intent.getStringExtra("tone") ?: "info").uppercase()) }.getOrDefault(Toast.Tone.INFO)
            toast.show(intent.getStringExtra("title") ?: "kasetka", intent.getStringExtra("text") ?: "", intent.getStringExtra("icon") ?: "!", tone)
        }
    }

    private val menuProbe = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            menu.toggle(intent.getStringExtra("pkg") ?: lastApp ?: packageName)
        }
    }

    override fun onServiceConnected() {
        Log.i("kasetka", "KeyService connected; named system keys: $keys, max Android key code ${KeyEvent.getMaxKeyCode()}")
        registerReceiver(battery, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        registerReceiver(probe, IntentFilter("app.kasetka.TOAST"), android.Manifest.permission.DUMP, null, Context.RECEIVER_EXPORTED)
        // The in-game menu over whatever is on screen, for checking it without starting a game (adb only, as above):
        // `adb shell am broadcast -a app.kasetka.MENU [--es pkg <package shown as the game>]`.
        registerReceiver(menuProbe, IntentFilter("app.kasetka.MENU"), android.Manifest.permission.DUMP, null, Context.RECEIVER_EXPORTED)
    }

    override fun onDestroy() {
        try {
            unregisterReceiver(battery)
            unregisterReceiver(probe)
            unregisterReceiver(menuProbe)
        } catch (_: Exception) {
        }
        super.onDestroy()
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        // kasetka is in front only when its activity is (the in-game menu is a window of kasetka's too).
        if (pkg == packageName) {
            if (event.className?.toString() == MainActivity::class.java.name) front = pkg
            return
        }
        // Only real apps (ones with a launcher entry): not kasetka, not the system UI, not input methods.
        if (pkg == packageName || packageManager.getLaunchIntentForPackage(pkg) == null) return
        lastApp = pkg
        front = pkg
        app.kasetka.Running.add(this, pkg) // opened some other way (e.g. from a game's own launcher): running too
    }

    override fun onKeyEvent(event: KeyEvent): Boolean {
        // Volume: ours, not Android's panel. Every press and auto-repeat steps; the key never reaches the system.
        when (event.keyCode) {
            KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.KEYCODE_VOLUME_DOWN -> {
                if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) Log.i("kasetka", "volume key ${event.keyCode}")
                if (event.action == KeyEvent.ACTION_DOWN) {
                    volume.step(if (event.keyCode == KeyEvent.KEYCODE_VOLUME_UP) 1 else -1)
                    menu.levelsChanged()
                }
                return true
            }
            KeyEvent.KEYCODE_VOLUME_MUTE -> {
                if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) volume.toggleMute()
                return true
            }
        }
        // The maker's keys have codes past Android's own (their names aren't always known to KeyEvent).
        val name = keys[event.keyCode]
            ?: if (event.keyCode > KeyEvent.getMaxKeyCode()) KeyEvent.keyCodeToString(event.keyCode) else return false
        if (event.action == KeyEvent.ACTION_UP && event.repeatCount == 0) {
            Log.i("kasetka", "system key $name")
            // Over a game: the in-game menu, leaving the game where it is. In kasetka: its own menu.
            val game = front?.takeIf { it != packageName }
            if (game != null || menu.showing) {
                menu.toggle(game ?: lastApp ?: return true)
                return true
            }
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
