package app.kasetka.input

import android.annotation.SuppressLint
import android.app.ActivityManager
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
import app.kasetka.Running
import app.kasetka.bridge.IconHandler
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

    val showing get() = root?.isAttachedToWindow == true

    fun toggle(pkg: String) = if (showing) hide() else show(pkg)

    @SuppressLint("SetJavaScriptEnabled")
    fun show(pkg: String) {
        game = pkg
        val view = root ?: build().also { root = it }
        if (view.isAttachedToWindow) return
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
        view.requestFocus()
        web?.evaluateJavascript("window.kasetka?.onShow?.()", null)
    }

    fun hide() {
        root?.takeIf { it.isAttachedToWindow }?.let { windows.removeView(it) }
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

    /** Called from overlay.html (on a binder thread: everything goes to the main thread). */
    inner class Api {
        @JavascriptInterface
        fun info(): String {
            val pkg = game ?: return "{}"
            val pm = service.packageManager
            val title = try {
                pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
            } catch (e: Exception) {
                pkg
            }
            return JSONObject().put("title", title).put("package", pkg).put("icon", IconHandler.url(pkg)).toString()
        }

        @JavascriptInterface
        fun resume() = main.post { hide() }.let {}

        @JavascriptInterface
        fun home() = main.post { hide(); toLauncher() }.let {}

        /** Back to kasetka, then end the game (now in the background, which a launcher may do). */
        @JavascriptInterface
        fun close() = main.post {
            val pkg = game ?: return@post
            hide()
            toLauncher()
            main.postDelayed({
                (service.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).killBackgroundProcesses(pkg)
                Running.remove(service, pkg)
            }, 700)
        }.let {}

        @JavascriptInterface
        fun screenshot() = main.post {
            hide()
            // After the menu is gone from the screen.
            main.postDelayed({ service.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_TAKE_SCREENSHOT) }, 250)
        }.let {}
    }
}
