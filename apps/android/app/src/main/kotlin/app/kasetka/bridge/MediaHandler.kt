package app.kasetka.bridge

import android.os.Environment
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.File
import java.io.FileInputStream

/**
 * Serves images from shared storage at https://appassets.androidplatform.net/media/<path under /sdcard>,
 * so covers (in /sdcard/kasetka/covers or next to ROMs) can be shown and used as WebGL textures.
 * Images only, read-only.
 */
class MediaHandler : WebViewAssetLoader.PathHandler {

    private val root: File = Environment.getExternalStorageDirectory().canonicalFile

    override fun handle(path: String): WebResourceResponse? {
        val file = File(root, path).canonicalFile
        if (!file.path.startsWith(root.path + File.separator) || !file.isFile) return null
        val type = TYPES[file.extension.lowercase()] ?: return null
        return WebResourceResponse(type, null, FileInputStream(file))
    }

    companion object {
        const val PATH = "/media/"
        private val TYPES = mapOf("png" to "image/png", "jpg" to "image/jpeg", "jpeg" to "image/jpeg", "webp" to "image/webp", "gif" to "image/gif")
    }
}
