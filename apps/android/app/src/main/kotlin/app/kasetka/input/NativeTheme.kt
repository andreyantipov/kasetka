package app.kasetka.input

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.util.TypedValue
import app.kasetka.R
import org.json.JSONObject

/**
 * The launcher's palette and design tokens on the native side, for the cards drawn over games (Toast, VolumeHud),
 * so they look like the web UI's. The launcher sends them whenever it paints a theme (Bridge.setTheme, from
 * `paintPalette`); they are kept, so a card shown before the launcher ever ran this session still matches.
 * Nothing here decides a look: before the launcher has sent a theme, the cards use the fallbacks below, which are
 * the default theme's dark palette and the SDK's tokens.
 */
class NativeTheme private constructor(private val context: Context, json: JSONObject) {
    private val palette = json.optJSONObject("palette") ?: JSONObject()
    private val tokens = json.optJSONObject("tokens") ?: JSONObject()

    /** A palette color by token name ("pill-dark", "accent", "critical"…). */
    fun color(name: String): Int = parseColor(palette.optString(name)) ?: parseColor(FALLBACK_PALETTE[name]) ?: Color.MAGENTA

    /** The color of a notice tone (info is the accent). */
    fun tone(tone: String): Int = color(if (tone == "info") "accent" else tone)

    /** A size token in dp (`dp("text", "body")` for setTextSize) or in px (`px("radius", "lg")`, `px("space", "md")`). */
    fun dp(group: String, name: String): Float = tokens.optJSONObject(group)?.optDouble(name)?.takeIf { !it.isNaN() }?.toFloat() ?: FALLBACK_TOKENS[group]?.get(name) ?: 0f
    fun px(group: String, name: String): Float = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, dp(group, name), context.resources.displayMetrics)
    fun ms(name: String): Long = tokens.optJSONObject("motion")?.optLong(name, -1)?.takeIf { it >= 0 } ?: (FALLBACK_TOKENS["motion"]?.get(name)?.toLong() ?: 160L)

    /** The launcher's font (Space Mono, bundled from the web UI's copy). */
    val font: Typeface get() = try { context.resources.getFont(R.font.space_mono) } catch (_: Exception) { Typeface.MONOSPACE }
    val fontBold: Typeface get() = try { context.resources.getFont(R.font.space_mono_bold) } catch (_: Exception) { Typeface.create(Typeface.MONOSPACE, Typeface.BOLD) }

    companion object {
        private const val PREFS = "kasetka"
        private const val KEY = "theme"

        fun save(context: Context, json: String) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
        }

        fun load(context: Context): NativeTheme {
            val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
            val json = try { if (raw != null) JSONObject(raw) else JSONObject() } catch (_: Exception) { JSONObject() }
            return NativeTheme(context, json)
        }

        /** CSS colors as themes write them: #rgb, #rrggbb, #rrggbbaa, rgb(…), rgba(…). */
        fun parseColor(css: String?): Int? {
            val s = css?.trim()?.lowercase() ?: return null
            if (s.startsWith("#")) {
                val h = s.substring(1)
                val full = when (h.length) {
                    3, 4 -> h.map { "$it$it" }.joinToString("")
                    6, 8 -> h
                    else -> return null
                }
                val v = full.toLongOrNull(16) ?: return null
                return if (full.length == 6) (0xFF000000 or v).toInt() else (((v and 0xFF) shl 24) or (v ushr 8)).toInt()
            }
            val m = Regex("""rgba?\(([^)]*)\)""").matchEntire(s) ?: return null
            val parts = m.groupValues[1].split(Regex("""[\s,/]+""")).filter { it.isNotEmpty() }
            if (parts.size < 3) return null
            val (r, g, b) = parts.take(3).map { it.toFloatOrNull()?.toInt()?.coerceIn(0, 255) ?: return null }
            val a = parts.getOrNull(3)?.let { if (it.endsWith("%")) it.dropLast(1).toFloatOrNull()?.div(100) else it.toFloatOrNull() } ?: 1f
            return Color.argb((a.coerceIn(0f, 1f) * 255).toInt(), r, g, b)
        }

        private val FALLBACK_PALETTE = mapOf(
            "fg" to "#ecebf2", "accent" to "#7b8fff", "pill" to "#2a2931", "pill-fg" to "#ecebf2",
            "pill-dark" to "#ecebf2", "pill-dark-fg" to "#16151b", "bar-edge" to "rgba(255, 255, 255, 0.08)",
            "good" to "#3fb950", "warn" to "#f0a020", "critical" to "#e5484d", "on-accent" to "#ffffff",
        )
        private val FALLBACK_TOKENS = mapOf(
            "space" to mapOf("xs" to 4f, "sm" to 6f, "md" to 8f, "lg" to 12f),
            "radius" to mapOf("sm" to 6f, "md" to 9f, "lg" to 12f, "full" to 999f),
            "text" to mapOf("caption" to 10f, "body" to 12f, "title" to 14f, "display" to 16f),
            "layout" to mapOf("barH" to 24f, "edge" to 12f, "row" to 20f),
            "motion" to mapOf("fast" to 100f, "base" to 160f, "slow" to 240f),
        )
    }
}
