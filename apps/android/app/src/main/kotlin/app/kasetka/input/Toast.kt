package app.kasetka.input

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView

/**
 * A notification drawn over a running game, the same look as the launcher's toasts (core-ui Notice): a dark rounded
 * card at the top centre with a coloured badge, a bold title and a line of text. It never takes touches or keys, and
 * leaves by itself. Shown from the accessibility service, so it needs no overlay permission.
 */
class Toast(private val service: AccessibilityService) {

    enum class Tone(val color: Int) { INFO(0xFF6D5CFF.toInt()), GOOD(0xFF3FB950.toInt()), WARN(0xFFF0A020.toInt()), CRITICAL(0xFFE5484D.toInt()) }

    private val windows = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val main = Handler(Looper.getMainLooper())
    private var current: View? = null

    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, service.resources.displayMetrics)

    fun show(title: String, text: String, icon: String, tone: Tone, ttlMs: Long = if (tone == Tone.CRITICAL) 6000 else 3500) = main.post {
        current?.let { remove(it) }
        val card = LinearLayout(service).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            val pad = dp(8f).toInt()
            setPadding(pad, dp(6f).toInt(), dp(12f).toInt(), dp(6f).toInt())
            background = GradientDrawable().apply {
                cornerRadius = dp(12f)
                setColor(0xEE15141A.toInt())
                if (tone == Tone.CRITICAL) setStroke(dp(1.5f).toInt(), tone.color) else setStroke(dp(1f).toInt(), 0x1FFFFFFF)
            }
            elevation = dp(8f)
        }
        val badge = TextView(service).apply {
            this.text = icon
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_DIP, 9f)
            typeface = Typeface.DEFAULT_BOLD
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(tone.color) }
        }
        card.addView(badge, LinearLayout.LayoutParams(dp(18f).toInt(), dp(18f).toInt()).apply { marginEnd = dp(8f).toInt() })
        val lines = LinearLayout(service).apply { orientation = LinearLayout.VERTICAL }
        lines.addView(TextView(service).apply {
            this.text = title
            setTextColor(0xFFF2F0F7.toInt())
            setTextSize(TypedValue.COMPLEX_UNIT_DIP, 11f)
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        })
        lines.addView(TextView(service).apply {
            this.text = text
            setTextColor(0xBFF2F0F7.toInt())
            setTextSize(TypedValue.COMPLEX_UNIT_DIP, 10f)
            typeface = Typeface.MONOSPACE
        })
        card.addView(lines)

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = dp(12f).toInt()
        }
        try {
            windows.addView(card, params)
        } catch (e: Exception) {
            return@post
        }
        current = card
        card.alpha = 0f
        card.translationY = -dp(10f)
        card.animate().alpha(1f).translationY(0f).setDuration(220).start()
        main.postDelayed({
            card.animate().alpha(0f).translationY(-dp(10f)).setDuration(200).withEndAction { remove(card) }.start()
        }, ttlMs)
    }

    private fun remove(view: View) {
        if (current === view) current = null
        try {
            windows.removeView(view)
        } catch (_: Exception) {
        }
    }
}
