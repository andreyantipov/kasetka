package app.kasetka

import android.annotation.SuppressLint
import android.content.pm.ApplicationInfo
import android.app.Activity
import android.os.Bundle
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebView
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import app.kasetka.bridge.Bridge
import app.kasetka.bridge.ExtensionsHandler
import app.kasetka.bridge.IconHandler
import app.kasetka.bridge.MediaHandler
import org.json.JSONObject
import app.kasetka.input.GamepadForwarder

/**
 * The whole launcher is one full-screen WebView running the web UI (React + json-render) from assets/web.
 * Native work (listing apps and ROMs, launching games) goes through [Bridge];
 * gamepad input is captured here and forwarded to JS by [GamepadForwarder],
 * because Android WebView's Gamepad API is unreliable.
 */
class MainActivity : Activity() {
    companion object {
        /** Set by [app.kasetka.input.KeyService] when a handheld button (e.g. AYA) brought kasetka to the front. */
        const val EXTRA_SYSTEM_KEY = "app.kasetka.SYSTEM_KEY"

        /** kasetka itself is on screen (between onResume and onPause); then the page shows notifications itself. */
        @Volatile
        var onScreen = false
    }

    private lateinit var webView: WebView
    private lateinit var gamepad: GamepadForwarder

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val assets = WebViewAssetLoader.Builder()
            .addPathHandler(IconHandler.PATH, IconHandler(this))
            .addPathHandler(ExtensionsHandler.PATH, ExtensionsHandler())
            .addPathHandler(MediaHandler.PATH, MediaHandler())
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        // Debug builds expose the page to chrome://inspect over adb.
        WebView.setWebContentsDebuggingEnabled(applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            webViewClient = object : WebViewClientCompat() {
                override fun shouldInterceptRequest(view: WebView, request: android.webkit.WebResourceRequest) =
                    assets.shouldInterceptRequest(request.url)

                // If the page's renderer dies, Android would otherwise kill the whole launcher, and repeated
                // crashes get the renderer blocked ("process is bad") until reboot: log it and start over.
                override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                    Log.e("kasetka", "WebView renderer gone (crashed=${detail.didCrash()}, priority=${detail.rendererPriorityAtExit()})")
                    (view.parent as? android.view.ViewGroup)?.removeView(view)
                    view.destroy()
                    recreate()
                    return true
                }
            }
            // Page console → logcat (tag "kasetka"), so the CLI and agents can see UI errors.
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                    Log.println(
                        if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.ERROR else Log.INFO,
                        "kasetka",
                        "${message.message()} (${message.sourceId()}:${message.lineNumber()})",
                    )
                    return true
                }
            }
            addJavascriptInterface(Bridge(this@MainActivity) { id, ok, payload ->
                // JSONObject.quote makes any body a safe JS string literal.
                val js = "window.kasetka?.onNet?.(${JSONObject.quote(id)}, $ok, ${JSONObject.quote(payload)})"
                runOnUiThread { evaluateJavascript(js, null) }
            }, "KasetkaNative")
        }
        gamepad = GamepadForwarder(webView)
        // Bluetooth/Wi-Fi changes: the page re-reads them (Settings), at most every 150 ms.
        val connectivityChanged = Runnable { webView.evaluateJavascript("window.kasetka?.onConnectivity?.()", null) }
        app.kasetka.bridge.Connectivity.get(this).listener = {
            webView.removeCallbacks(connectivityChanged)
            webView.postDelayed(connectivityChanged, 150)
        }

        setContentView(webView)
        hideSystemBars()
        webView.loadUrl("https://appassets.androidplatform.net/web/index.html")
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        val key = intent.getStringExtra(EXTRA_SYSTEM_KEY) ?: return
        webView.evaluateJavascript("window.kasetka?.onSystemKey?.(${JSONObject.quote(key)})", null)
    }

    override fun onPause() {
        onScreen = false
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        onScreen = true
        hideSystemBars()
        webView.evaluateJavascript("window.kasetka?.onResume?.()", null)
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean =
        gamepad.onKey(event) || super.dispatchKeyEvent(event)

    override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean =
        gamepad.onMotion(event) || super.dispatchGenericMotionEvent(event)

    @Deprecated("Home screen: Back never leaves the launcher; the UI handles it.")
    override fun onBackPressed() {
        webView.evaluateJavascript("window.kasetka?.onBack?.()", null)
    }

    private fun hideSystemBars() {
        window.insetsController?.let {
            it.hide(WindowInsets.Type.systemBars())
            it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }
}
