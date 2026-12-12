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
 * A notification drawn over a running game, the same look as the launcher's toasts (the SDK's ToastCard), drawn from
 * the launcher's palette and tokens (NativeTheme): a rounded card at the top centre with a tone-colored badge, a bold
 * title and a line of text. It never takes touches or keys, and
 * leaves by itself. Shown from the accessibility service, so it needs no overlay permission.
 */
class Toast(private val service: AccessibilityService) {

    /** Notice tones; the color of each is the theme's (`accent` for info, then `good`, `warn`, `critical`). */
    enum class Tone(val token: String) { INFO("info"), GOOD("good"), WARN("warn"), CRITICAL("critical") }

    private val windows = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val main = Handler(Looper.getMainLooper())
    private var current: View? = null

    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, service.resources.displayMetrics)

    fun show(title: String, text: String, icon: String, tone: Tone, ttlMs: Long = if (tone == Tone.CRITICAL) 6000 else 3500) = main.post {
        current?.let { remove(it) }
        val t = NativeTheme.load(service)
        val toneColor = t.tone(tone.token)
        val fg = t.color("pill-dark-fg")
        val card = LinearLayout(service).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(t.px("space", "md").toInt(), t.px("space", "sm").toInt(), t.px("space", "lg").toInt(), t.px("space", "sm").toInt())
            background = GradientDrawable().apply {
                cornerRadius = t.px("radius", "lg")
                setColor(t.color("pill-dark"))
                if (tone == Tone.CRITICAL) setStroke(dp(1.5f).toInt(), toneColor)
            }
            elevation = dp(8f)
        }
        val badge = TextView(service).apply {
            this.text = icon
            gravity = Gravity.CENTER
            setTextColor(t.color("on-accent"))
            setTextSize(TypedValue.COMPLEX_UNIT_DIP, t.dp("text", "caption"))
            typeface = t.fontBold
            includeFontPadding = false
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(toneColor) }
        }
        card.addView(badge, LinearLayout.LayoutParams(dp(18f).toInt(), dp(18f).toInt()).apply { marginEnd = t.px("space", "md").toInt() })
        val lines = LinearLayout(service).apply { orientation = LinearLayout.VERTICAL }
        if (title.isNotEmpty()) lines.addView(TextView(service).apply {
            this.text = title
            setTextColor(fg)
            setTextSize(TypedValue.COMPLEX_UNIT_DIP, t.dp("text", "body"))
            typeface = t.fontBold
        })
        lines.addView(TextView(service).apply {
            this.text = text
            setTextColor(if (title.isNotEmpty()) (fg and 0x00FFFFFF) or (0xBF shl 24) else fg)
            setTextSize(TypedValue.COMPLEX_UNIT_DIP, t.dp("text", "body"))
            typeface = t.font
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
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
            // Over a game there is no top bar: the card keeps the layout's edge gap from the top.
            y = t.px("layout", "edge").toInt()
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
