package app.kasetka.bridge

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

/**
 * Serves app icons to the page as PNGs at https://appassets.androidplatform.net/icon/<package>.png,
 * so the UI can use them as ordinary image URLs (and as WebGL textures — same origin).
 */
class IconHandler(private val context: Context) : WebViewAssetLoader.PathHandler {

    override fun handle(path: String): WebResourceResponse? {
        val pkg = path.removeSuffix(".png")
        val drawable = try {
            context.packageManager.getApplicationIcon(pkg)
        } catch (e: Exception) {
            return null
        }
        val size = 256
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        drawable.setBounds(0, 0, size, size)
        drawable.draw(Canvas(bitmap))
        val png = ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        return WebResourceResponse("image/png", null, ByteArrayInputStream(png))
    }

    companion object {
        const val PATH = "/icon/"
        fun url(pkg: String) = "https://appassets.androidplatform.net$PATH$pkg.png"
    }
}
