package app.kasetka.bridge

import android.os.Environment
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.File
import java.io.FileInputStream

/**
 * Serves third-party extensions from /sdcard/kasetka/extensions/ at
 * https://appassets.androidplatform.net/ext/<id>/<file>, same origin as the UI so it can fetch and import them.
 * Read-only, and never outside that folder.
 */
class ExtensionsHandler : WebViewAssetLoader.PathHandler {

    private val root: File = File(Environment.getExternalStorageDirectory(), "kasetka/extensions").canonicalFile

    override fun handle(path: String): WebResourceResponse? {
        val file = File(root, path).canonicalFile
        if (!file.path.startsWith(root.path + File.separator) || !file.isFile) return null
        val type = when (file.extension.lowercase()) {
            "js", "mjs" -> "text/javascript"
            "json" -> "application/json"
            "css" -> "text/css"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "svg" -> "image/svg+xml"
            "webp" -> "image/webp"
            else -> "application/octet-stream"
        }
        return WebResourceResponse(type, "utf-8", FileInputStream(file)).apply {
            responseHeaders = mapOf("Cache-Control" to "no-cache")
        }
    }

    companion object {
        const val PATH = "/ext/"
    }
}
