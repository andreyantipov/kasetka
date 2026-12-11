package app.kasetka

import android.content.Context

/**
 * The apps kasetka started (or saw in front, via KeyService) and has not stopped: what "running" means here.
 * Android hides other apps' processes from a launcher, and kasetka needs no more than this: it starts the games.
 * An app Android closes on its own stays listed until it is started again or stopped from kasetka.
 */
object Running {
    private const val PREFS = "running"
    private const val KEY = "packages"

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun all(context: Context): Set<String> = prefs(context).getStringSet(KEY, emptySet()) ?: emptySet()

    fun add(context: Context, pkg: String) {
        if (pkg.isEmpty() || pkg == context.packageName) return
        val now = all(context)
        if (pkg !in now) prefs(context).edit().putStringSet(KEY, now + pkg).apply()
    }

    fun remove(context: Context, pkg: String) {
        prefs(context).edit().putStringSet(KEY, all(context) - pkg).apply()
    }
}
