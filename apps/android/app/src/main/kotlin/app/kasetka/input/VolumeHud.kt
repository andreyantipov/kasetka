package app.kasetka.input

import android.accessibilityservice.AccessibilityService
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import app.kasetka.R

/**
 * kasetka's own volume control, instead of Android's panel: the volume keys change the media volume directly (no
 * system UI) and a small card at the top centre shows it — the speaker icon, a bar that glides to the new level and
 * the number — then fades away. Drawn like the launcher's toasts, from its palette and tokens (NativeTheme).
 * Never takes touches or keys.
 *
 * The window is added once and only hidden between uses, so it appears on the very next frame.
 */
class VolumeHud(private val service: AccessibilityService) {
    private val audio = service.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val windows = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val main = Handler(Looper.getMainLooper())
    private var card: LinearLayout? = null
    private lateinit var icon: ImageView
    private lateinit var bar: Bar
    private lateinit var number: TextView
    private val hide = Runnable { card?.animate()?.alpha(0f)?.translationY(-dp(8f))?.setDuration(180)?.withEndAction { card?.visibility = View.GONE }?.start() }

    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, service.resources.displayMetrics)

    /** One step up (+1) or down (-1) of the media volume, then shows where it is. */
    fun step(direction: Int) {
        audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, if (direction > 0) AudioManager.ADJUST_RAISE else AudioManager.ADJUST_LOWER, 0)
        show()
    }

    fun toggleMute() {
        audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_TOGGLE_MUTE, 0)
        show()
    }

    fun show() {
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val level = if (audio.isStreamMute(AudioManager.STREAM_MUSIC)) 0 else audio.getStreamVolume(AudioManager.STREAM_MUSIC)
        val v = card ?: build()
        style(v)
        val fraction = level.toFloat() / max
        icon.setImageResource(if (level == 0) R.drawable.ic_speaker_off else if (fraction < 0.5f) R.drawable.ic_speaker_low else R.drawable.ic_speaker_high)
        number.text = "${(fraction * 100).toInt()}"
        bar.glideTo(fraction)
        main.removeCallbacks(hide)
        if (v.visibility != View.VISIBLE) {
            v.animate().cancel()
            v.alpha = 0f
            v.translationY = -dp(8f)
            v.visibility = View.VISIBLE
            v.animate().alpha(1f).translationY(0f).setDuration(160).setInterpolator(DecelerateInterpolator()).start()
        } else if (v.alpha < 1f) {
            v.animate().cancel()
            v.animate().alpha(1f).translationY(0f).setDuration(100).start()
        }
        main.postDelayed(hide, 1400)
    }

    /** The theme the card was last drawn with; it is restyled when the launcher sends another one. */
    private var styled: String? = null

    private fun style(v: LinearLayout) {
        val raw = service.getSharedPreferences("kasetka", Context.MODE_PRIVATE).getString("theme", null)
        if (raw == styled) return
        styled = raw
        val t = NativeTheme.load(service)
        val fg = t.color("pill-dark-fg")
        v.setPadding(t.px("space", "md").toInt(), t.px("space", "sm").toInt(), t.px("space", "lg").toInt(), t.px("space", "sm").toInt())
        v.background = GradientDrawable().apply {
            cornerRadius = t.px("radius", "lg")
            setColor(t.color("pill-dark"))
        }
        icon.setColorFilter(fg)
        bar.colors(track = (fg and 0x00FFFFFF) or (0x38 shl 24), fill = fg)
        number.setTextColor(fg)
        number.setTextSize(TypedValue.COMPLEX_UNIT_DIP, t.dp("text", "body"))
        number.typeface = t.fontBold
        (icon.layoutParams as LinearLayout.LayoutParams).marginEnd = t.px("space", "md").toInt()
        (bar.layoutParams as LinearLayout.LayoutParams).marginEnd = t.px("space", "md").toInt()
        (v.layoutParams as? WindowManager.LayoutParams)?.let {
            it.y = t.px("layout", "edge").toInt()
            windows.updateViewLayout(v, it)
        }
    }

    private fun build(): LinearLayout {
        val v = LinearLayout(service).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            elevation = dp(8f)
            visibility = View.GONE
        }
        icon = ImageView(service)
        v.addView(icon, LinearLayout.LayoutParams(dp(16f).toInt(), dp(16f).toInt()))
        bar = Bar(service)
        v.addView(bar, LinearLayout.LayoutParams(dp(120f).toInt(), dp(4f).toInt()))
        number = TextView(service).apply {
            minWidth = dp(24f).toInt()
            gravity = Gravity.END
        }
        v.addView(number)
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = 0
        }
        windows.addView(v, params)
        card = v
        style(v)
        return v
    }

    /** The level bar: a track and a fill that glides to each new level. */
    private class Bar(context: Context) : View(context) {
        private var shown = -1f
        private var anim: ValueAnimator? = null
        private val track = Paint(Paint.ANTI_ALIAS_FLAG)
        private val fill = Paint(Paint.ANTI_ALIAS_FLAG)

        fun colors(track: Int, fill: Int) {
            this.track.color = track
            this.fill.color = fill
            invalidate()
        }
        private val r = RectF()

        fun glideTo(target: Float) {
            anim?.cancel()
            if (shown < 0f) {
                shown = target
                invalidate()
                return
            }
            anim = ValueAnimator.ofFloat(shown, target).apply {
                duration = 120
                interpolator = DecelerateInterpolator()
                addUpdateListener { shown = it.animatedValue as Float; invalidate() }
                start()
            }
        }

        override fun onDraw(canvas: Canvas) {
            val h = height.toFloat()
            r.set(0f, 0f, width.toFloat(), h)
            canvas.drawRoundRect(r, h / 2, h / 2, track)
            if (shown > 0f) {
                r.set(0f, 0f, (width * shown).coerceAtLeast(h), h)
                canvas.drawRoundRect(r, h / 2, h / 2, fill)
            }
        }
    }
}
