package app.kasetka.input

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import app.kasetka.MainActivity
import app.kasetka.Device
import app.kasetka.bridge.IconHandler
import org.json.JSONArray
import org.json.JSONObject

/**
 * The in-game menu: a window over the running game (the game stays where it is, paused by losing focus) with
 * Resume, kasetka, Screenshot and Close game. Drawn by web/overlay.html in its own small WebView, kept between
 * showings so it opens instantly. Lives in [KeyService], which may put windows over any app.
 */
class GameMenu(private val service: KeyService) {
    private val main = Handler(Looper.getMainLooper())
    private val windows = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private var root: FrameLayout? = null
    private var web: WebView? = null
    private var game: String? = null

    /** Our own flag: a view is attached to its window only some frames after addView, too late to guard a second press. */
    var showing = false
        private set

    /** The picture of the game behind the panel (blurred, darkened); native, so no image crosses into the page. */
    private var backdrop: android.widget.ImageView? = null
    private val work = java.util.concurrent.Executors.newSingleThreadExecutor()

    /** The panel's width in overlay.css (--panel: 248px; a CSS px is a dp here), in pixels. */
    private val panelPx get() = 248 * service.resources.displayMetrics.density

    fun toggle(pkg: String) {
        if (showing) dismiss {} else capture { show(pkg, it) }
    }

    /**
     * Takes a picture of the screen before the menu covers it (this device cannot blur other windows itself) and
     * makes it soft off the main thread: shrunk to 1/12 and stretched back (a cheap, smooth blur), then darkened.
     */
    private fun capture(then: (android.graphics.Bitmap?) -> Unit) {
        if (Build.VERSION.SDK_INT < 30) return then(null)
        service.takeScreenshot(android.view.Display.DEFAULT_DISPLAY, work, object : android.accessibilityservice.AccessibilityService.TakeScreenshotCallback {
            override fun onSuccess(shot: android.accessibilityservice.AccessibilityService.ScreenshotResult) {
                val soft = try {
                    val hw = android.graphics.Bitmap.wrapHardwareBuffer(shot.hardwareBuffer, shot.colorSpace)
                    val full = hw?.copy(android.graphics.Bitmap.Config.ARGB_8888, false)
                    shot.hardwareBuffer.close()
                    full?.let { blurred(it) }
                } catch (e: Exception) {
                    null
                }
                main.post { then(soft) }
            }

            override fun onFailure(errorCode: Int) {
                android.util.Log.i("kasetka", "menu screenshot failed $errorCode")
                main.post { then(null) }
            }
        })
    }

    private fun blurred(src: android.graphics.Bitmap): android.graphics.Bitmap {
        val tiny = android.graphics.Bitmap.createScaledBitmap(src, (src.width / 12).coerceAtLeast(1), (src.height / 12).coerceAtLeast(1), true)
        val out = android.graphics.Bitmap.createScaledBitmap(tiny, src.width / 2, src.height / 2, true)
        val canvas = android.graphics.Canvas(out)
        canvas.drawColor(0x8C000000.toInt()) // ~55% darker
        return out
    }

    private val hiddenFlags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
    private var params: WindowManager.LayoutParams? = null
    private var shown = 0L

    /**
     * The window is added once and then only hidden (its view GONE, so the system hides its surface, and it takes no
     * touches or keys). Re-adding it every time made the page take ~0.6 s to draw again — the stutter on opening.
     */
    private fun attach(): FrameLayout {
        root?.let { return it }
        val view = build().also { root = it }
        view.visibility = android.view.View.GONE
        val p = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED or hiddenFlags,
            PixelFormat.TRANSLUCENT,
        )
        p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
        windows.addView(view, p)
        params = p
        return view
    }

    private fun interactive(on: Boolean) {
        val p = params ?: return
        p.flags = if (on) p.flags and hiddenFlags.inv() else p.flags or hiddenFlags
        root?.let { windows.updateViewLayout(it, p) }
    }

    fun show(pkg: String, picture: android.graphics.Bitmap? = null) {
        game = pkg
        if (showing) return
        showing = true
        val view = attach()
        val page = web ?: return
        backdrop?.setImageBitmap(picture)
        backdrop?.setBackgroundColor(if (picture == null) 0xE6101016.toInt() else Color.TRANSPARENT)
        view.animate().cancel()
        page.animate().cancel()
        view.alpha = 0f
        // The page's panel is its right edge; sliding the whole (otherwise transparent) page slides the panel.
        page.translationX = panelPx
        view.visibility = android.view.View.VISIBLE
        interactive(true)
        view.requestFocus()
        page.evaluateJavascript("window.kasetka?.onShow?.()", null)
        // Animate only once the page has drawn its fresh state (else the panel pops in after the slide).
        val id = ++shown
        val go = Runnable {
            if (id != shown || !showing) return@Runnable
            shown++ // once
            view.animate().alpha(1f).setDuration(160).setInterpolator(android.view.animation.DecelerateInterpolator()).start()
            page.animate().translationX(0f).setDuration(260).setInterpolator(android.view.animation.PathInterpolator(0.16f, 1f, 0.3f, 1f)).start()
        }
        page.postVisualStateCallback(id, object : WebView.VisualStateCallback() {
            override fun onComplete(requestId: Long) = main.post(go).let {}
        })
        main.postDelayed(go, 250) // in case the page never answers
    }

    /**
     * The one way the menu goes away (every action, B, a tap on the game, AYA again): fade out, hide the window,
     * then do `then`. Safe to call twice — only the first counts.
     */
    /** Volume or brightness changed from outside (the volume keys): the open menu's sliders follow. */
    fun levelsChanged() {
        if (showing) web?.evaluateJavascript("window.kasetka?.onLevels?.()", null)
    }

    fun dismiss(then: () -> Unit) {
        if (!showing) return
        showing = false
        shown++
        val view = root ?: return then()
        val page = web
        view.animate().cancel()
        page?.animate()?.cancel()
        page?.animate()?.translationX(panelPx)?.setDuration(140)?.setInterpolator(android.view.animation.AccelerateInterpolator())?.start()
        view.animate().alpha(0f).setDuration(140).setInterpolator(android.view.animation.AccelerateInterpolator()).withEndAction {
            view.visibility = android.view.View.GONE
            interactive(false)
            backdrop?.setImageBitmap(null)
            page?.evaluateJavascript("window.kasetka?.onHidden?.()", null)
            then()
        }.start()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun build(): FrameLayout {
        val assets = WebViewAssetLoader.Builder()
            .addPathHandler(IconHandler.PATH, IconHandler(service))
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(service))
            .build()
        val view = WebView(service).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            setBackgroundColor(Color.TRANSPARENT)
            webViewClient = object : WebViewClientCompat() {
                override fun shouldInterceptRequest(view: WebView, request: android.webkit.WebResourceRequest) =
                    assets.shouldInterceptRequest(request.url)
            }
            addJavascriptInterface(Api(), "KasetkaOverlay")
            loadUrl("https://appassets.androidplatform.net/web/overlay.html")
        }
        web = view
        val pad = GamepadForwarder(view)
        return object : FrameLayout(service) {
            override fun dispatchKeyEvent(event: KeyEvent) = pad.onKey(event) || super.dispatchKeyEvent(event)
            override fun dispatchGenericMotionEvent(event: MotionEvent) = pad.onMotion(event) || super.dispatchGenericMotionEvent(event)
        }.apply {
            isFocusable = true
            isFocusableInTouchMode = true
            addView(android.widget.ImageView(service).apply {
                scaleType = android.widget.ImageView.ScaleType.CENTER_CROP
                backdrop = this
            })
            addView(view)
        }
    }

    private fun toLauncher() = service.startActivity(
        Intent(service, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
    )

    private fun label(pkg: String): String = try {
        service.packageManager.let { it.getApplicationLabel(it.getApplicationInfo(pkg, 0)).toString() }
    } catch (e: Exception) {
        pkg
    }

    private fun app(pkg: String) = JSONObject().put("package", pkg).put("title", label(pkg)).put("icon", IconHandler.url(pkg))

    /** Called from overlay.html (on a binder thread: everything goes to the main thread). */
    inner class Api {
        /** JSON: { volume, brightness } in 0..1. */
        @JavascriptInterface
        fun levels(): String {
            val audio = service.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
            val max = audio.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC).coerceAtLeast(1)
            val bright = android.provider.Settings.System.getInt(service.contentResolver, android.provider.Settings.System.SCREEN_BRIGHTNESS, 128)
            return JSONObject()
                .put("volume", audio.getStreamVolume(android.media.AudioManager.STREAM_MUSIC).toDouble() / max)
                .put("brightness", bright / 255.0)
                .put("canBrightness", android.provider.Settings.System.canWrite(service))
                .toString()
        }

        @JavascriptInterface
        fun setVolume(level: Double) {
            val audio = service.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
            val max = audio.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC)
            audio.setStreamVolume(android.media.AudioManager.STREAM_MUSIC, (level.coerceIn(0.0, 1.0) * max).toInt(), 0)
        }

        /** Needs WRITE_SETTINGS (granted to kasetka as a system app; else the profile grants the app op). */
        @JavascriptInterface
        fun setBrightness(level: Double) {
            if (!android.provider.Settings.System.canWrite(service)) return
            val r = service.contentResolver
            android.provider.Settings.System.putInt(r, android.provider.Settings.System.SCREEN_BRIGHTNESS_MODE, 0)
            android.provider.Settings.System.putInt(r, android.provider.Settings.System.SCREEN_BRIGHTNESS, (level.coerceIn(0.02, 1.0) * 255).toInt())
        }

        /** JSON: the app under the menu. */
        @JavascriptInterface
        fun info(): String = game?.let { app(it).toString() } ?: "{}"

        /** JSON array: the apps left open, the one under the menu first. */
        @JavascriptInterface
        fun running(): String {
            val out = JSONArray()
            val open = Device.open(service)
            (listOfNotNull(game) + open.filter { it != game }).forEach { out.put(app(it)) }
            return out.toString()
        }

        /** JSON: { battery: 0..100, charging }. The game hides Android's status bar; the menu shows these instead. */
        @JavascriptInterface
        fun status(): String {
            val bm = service.getSystemService(Context.BATTERY_SERVICE) as android.os.BatteryManager
            return JSONObject()
                .put("battery", bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY))
                .put("charging", bm.isCharging)
                .toString()
        }

        @JavascriptInterface
        fun resume() = main.post { dismiss {} }.let {}

        @JavascriptInterface
        fun home() = main.post { dismiss { toLauncher() } }.let {}

        /** Brings another open app to the front, where it was. */
        @JavascriptInterface
        fun switchTo(pkg: String) = main.post {
            val from = game
            dismiss { if (pkg != from) Device.bringToFront(service, pkg) }
        }.let {}

        /**
         * Ends an open app. The one under the menu first goes behind kasetka (a launcher may end background apps);
         * the menu stays up when it was another one, so several can be closed in a row.
         */
        @JavascriptInterface
        fun close(pkg: String) = main.post {
            if (pkg == game) {
                dismiss {
                    toLauncher()
                    main.postDelayed({ Device.stop(service, pkg) }, 700)
                }
            } else {
                Device.stop(service, pkg)
            }
        }.let {}

        /** After the menu is gone from the screen. */
        @JavascriptInterface
        fun screenshot() = main.post {
            dismiss { main.postDelayed({ service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_TAKE_SCREENSHOT) }, 150) }
        }.let {}
    }
}
