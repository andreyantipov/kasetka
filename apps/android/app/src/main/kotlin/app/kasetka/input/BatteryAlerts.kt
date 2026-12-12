package app.kasetka.input

/**
 * The battery notifications a handheld is expected to give, while a game is in front (the launcher gives the same
 * ones itself, apps/web/src/host/battery.ts — keep the two in step): low at 20%, again at 10%, critical at 5%, each
 * once per discharge; "Charging" when plugged in; "Fully charged" at 100%.
 */
class BatteryAlerts {
    data class Alert(val title: String, val text: String, val icon: String, val tone: Toast.Tone)

    private var announced: Int? = null
    private var charging: Boolean? = null
    private var full = false

    private fun stepOf(level: Int): Int? = STEPS.filter { level <= it }.lastOrNull()

    fun next(level: Int, plugged: Boolean): Alert? {
        if (plugged) {
            val was = charging
            val wasFull = full
            announced = null
            charging = true
            full = level >= 100
            if (was == false) return Alert("Charging", "$level%", "⚡", Toast.Tone.GOOD)
            if (level >= 100 && !wasFull && was == true) return Alert("Fully charged", "100%", "⚡", Toast.Tone.GOOD)
            return null
        }
        charging = false
        full = false
        val step = stepOf(level) ?: return null
        if (announced?.let { step >= it } == true) return null
        announced = step
        return if (step <= 5) Alert("Battery critically low", "$level% left — save your game", "!", Toast.Tone.CRITICAL)
        else Alert("Battery low", if (step <= 10) "$level% left — plug in soon" else "$level% left", "!", Toast.Tone.WARN)
    }

    companion object {
        val STEPS = listOf(20, 10, 5)
    }
}
