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
import app.kasetka.input.GamepadForwarder

/**
 * The whole launcher is one full-screen WebView running the Three.js UI from assets/web.
 * Native work (listing apps and ROMs, launching games) goes through [Bridge];
 * gamepad input is captured here and forwarded to JS by [GamepadForwarder],
 * because Android WebView's Gamepad API is unreliable.
 */
class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var gamepad: GamepadForwarder

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val assets = WebViewAssetLoader.Builder()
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
            addJavascriptInterface(Bridge(this@MainActivity), "KasetkaNative")
        }
        gamepad = GamepadForwarder(webView)

        setContentView(webView)
        hideSystemBars()
        webView.loadUrl("https://appassets.androidplatform.net/web/index.html")
    }

    override fun onResume() {
        super.onResume()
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
