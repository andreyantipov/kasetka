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

    /** The game as it was when the menu opened (small JPEG data URL), drawn blurred behind the menu. */
    @Volatile
    private var backdrop: String = ""

    fun toggle(pkg: String) = if (showing) hide() else capture { show(pkg) }

    /** Takes a picture of the screen before the menu covers it (this device cannot blur other windows itself). */
    private fun capture(then: () -> Unit) {
        if (Build.VERSION.SDK_INT < 30) return then()
        service.takeScreenshot(android.view.Display.DEFAULT_DISPLAY, service.mainExecutor, object : android.accessibilityservice.AccessibilityService.TakeScreenshotCallback {
            override fun onSuccess(shot: android.accessibilityservice.AccessibilityService.ScreenshotResult) {
                backdrop = try {
                    val full = android.graphics.Bitmap.wrapHardwareBuffer(shot.hardwareBuffer, shot.colorSpace)
                        ?.copy(android.graphics.Bitmap.Config.ARGB_8888, false)
                    shot.hardwareBuffer.close()
                    full?.let {
                        // Half size: the game stays recognisable next to the panel, and it crosses into JS as a string.
                        val small = android.graphics.Bitmap.createScaledBitmap(it, it.width / 2, it.height / 2, true)
                        val out = java.io.ByteArrayOutputStream()
                        small.compress(android.graphics.Bitmap.CompressFormat.JPEG, 75, out)
                        "data:image/jpeg;base64," + android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP)
                    } ?: ""
                } catch (e: Exception) {
                    ""
                }
                then()
            }

            override fun onFailure(errorCode: Int) {
                backdrop = ""
                then()
            }
        })
    }

    @SuppressLint("SetJavaScriptEnabled")
    fun show(pkg: String) {
        game = pkg
        if (showing) return
        val view = root ?: build().also { root = it }
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
            PixelFormat.TRANSLUCENT,
        )
        // The game behind goes soft (where the device supports cross-window blur).
        if (Build.VERSION.SDK_INT >= 31 && windows.isCrossWindowBlurEnabled) {
            params.flags = params.flags or WindowManager.LayoutParams.FLAG_BLUR_BEHIND
            params.blurBehindRadius = 48
        }
        params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
        windows.addView(view, params)
        showing = true
        view.requestFocus()
        web?.evaluateJavascript("window.kasetka?.onShow?.()", null)
    }

    fun hide() {
        if (!showing) return
        showing = false
        root?.let { windows.removeView(it) }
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
        /** The game under the menu as a picture (data URL), or "". */
        @JavascriptInterface
        fun backdrop(): String = backdrop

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
        fun resume() = main.post { hide() }.let {}

        @JavascriptInterface
        fun home() = main.post { hide(); toLauncher() }.let {}

        /** Brings another open app to the front, where it was. */
        @JavascriptInterface
        fun switchTo(pkg: String) = main.post {
            hide()
            if (pkg != game) Device.bringToFront(service, pkg)
        }.let {}

        /**
         * Ends an open app. The one under the menu first goes behind kasetka (a launcher may end background apps);
         * the menu stays up when it was another one, so several can be closed in a row.
         */
        @JavascriptInterface
        fun close(pkg: String) = main.post {
            if (pkg == game) {
                hide()
                toLauncher()
                main.postDelayed({ Device.stop(service, pkg) }, 700)
            } else {
                Device.stop(service, pkg)
            }
        }.let {}

        @JavascriptInterface
        fun screenshot() = main.post {
            hide()
            // After the menu is gone from the screen.
            main.postDelayed({ service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_TAKE_SCREENSHOT) }, 250)
        }.let {}
    }
}
