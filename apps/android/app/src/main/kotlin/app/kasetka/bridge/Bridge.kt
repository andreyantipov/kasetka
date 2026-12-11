package app.kasetka.bridge

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.os.Environment
import android.util.Log
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * JS-facing API, exposed as `window.KasetkaNative`. Values cross the bridge as JSON strings;
 * apps/web/src/shared/native/NativeBridge.ts wraps them as an Effect service.
 *
 * The bridge only reports what the OS knows and executes intents; deciding what goes on which
 * shelf and how emulators are started is configuration (docs/config.md), not code.
 */
class Bridge(
    private val context: Context,
    /** Delivers a background request's result to the page: (request id, ok, body or saved path). */
    private val onNet: (String, Boolean, String) -> Unit,
) {

    private val storage: File get() = Environment.getExternalStorageDirectory()
    private val configDir: File get() = File(storage, "kasetka")

    /**
     * Launchable apps with what Android knows about them:
     * `[{ package, label, category, system, icon }]`. `category` is the app's declared
     * `android:appCategory` ("game", "audio", "video", ... or null); `icon` is a URL served by
     * [IconHandler].
     */
    @JavascriptInterface
    fun listApps(): String {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = JSONArray()
        pm.queryIntentActivities(intent, 0)
            .map { it.activityInfo.applicationInfo }
            .distinctBy { it.packageName }
            .filter { it.packageName != context.packageName }
            .sortedBy { it.loadLabel(pm).toString().lowercase() }
            .forEach { info ->
                apps.put(
                    JSONObject()
                        .put("package", info.packageName)
                        .put("label", info.loadLabel(pm).toString())
                        .put("category", categoryName(info))
                        .put("system", info.flags and ApplicationInfo.FLAG_SYSTEM != 0)
                        .put("icon", IconHandler.url(info.packageName)),
                )
            }
        return apps.toString()
    }

    /**
     * Files under a shared-storage directory (relative to /sdcard), recursively, whose extension
     * is in `extensionsJson` (a JSON array, lowercase, without dots). Returns paths relative to /sdcard.
     */
    @JavascriptInterface
    fun listFiles(dir: String, extensionsJson: String): String {
        val root = File(storage, dir)
        val out = JSONArray()
        if (!root.canonicalPath.startsWith(storage.canonicalPath) || !root.isDirectory) return out.toString()
        val exts = JSONArray(extensionsJson).let { a -> (0 until a.length()).map { a.getString(it) }.toSet() }
        root.walkTopDown()
            .filter { it.isFile && !it.name.startsWith(".") && it.extension.lowercase() in exts }
            .sortedBy { it.name.lowercase() }
            .forEach { out.put(it.relativeTo(storage).path) }
        return out.toString()
    }

    /** Starts an installed Android app by package name. */
    @JavascriptInterface
    fun launchApp(packageName: String): Boolean {
        val intent = context.packageManager.getLaunchIntentForPackage(packageName) ?: return false
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
    }

    /**
     * Packages with a live process, among the apps the launcher can start. Reading other apps' processes needs root
     * (granted to kasetka by the device profile); without it this is empty.
     */
    @JavascriptInterface
    fun runningPackages(): String {
        val out = JSONArray()
        val ps = root("ps -A -o NAME") ?: return out.toString()
        val launchable = context.packageManager
            .queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.packageName }.toSet()
        ps.lineSequence().map { it.trim().substringBefore(':') }
            .filter { it in launchable && it != context.packageName }
            .distinct().forEach { out.put(it) }
        return out.toString()
    }

    /** Stops an app: force-stop with root; otherwise Android lets the launcher kill it only while it is in the background. */
    @JavascriptInterface
    fun stopApp(packageName: String): Boolean {
        if (!PACKAGE_NAME.matches(packageName)) return false
        if (root("am force-stop $packageName") != null) return true
        (context.getSystemService(android.content.Context.ACTIVITY_SERVICE) as android.app.ActivityManager)
            .killBackgroundProcesses(packageName)
        return true
    }

    /** Runs a command as root (Magisk's su), or null when root is not granted or it fails/times out. */
    private fun root(command: String): String? = if (rootRefused) null else try {
        // Wait first (output is small, well under a pipe's buffer), so a hung su never blocks the UI for long.
        val p = ProcessBuilder("su", "-c", command).redirectErrorStream(true).start()
        if (!p.waitFor(2, java.util.concurrent.TimeUnit.SECONDS)) {
            p.destroy()
            null
        } else if (p.exitValue() == 0) {
            p.inputStream.bufferedReader().readText()
        } else {
            // Not granted: ask once per run, so Magisk is never asked (or prompts) again and again.
            rootRefused = true
            null
        }
    } catch (e: Exception) {
        null
    }

    /**
     * Starts an arbitrary intent described as JSON — this is how emulators are launched, from
     * templates in emulators.json:
     * `{ package, activity?, action?, data?, type?, extras?: { key: string|number|boolean }, flags?: ["clear_task", ...] }`.
     */
    @JavascriptInterface
    fun launchIntent(json: String): Boolean = try {
        val spec = JSONObject(json)
        val intent = Intent(spec.optString("action", Intent.ACTION_MAIN))
        val pkg = spec.optString("package", "")
        val activity = spec.optString("activity", "")
        // An empty package lets Android pick the handler (system screens like app info or uninstall).
        if (activity.isNotEmpty()) intent.component = ComponentName(pkg, activity) else if (pkg.isNotEmpty()) intent.setPackage(pkg)
        val data = spec.optString("data", "")
        val type = spec.optString("type", "")
        when {
            data.isNotEmpty() && type.isNotEmpty() -> intent.setDataAndType(Uri.parse(data), type)
            data.isNotEmpty() -> intent.data = Uri.parse(data)
            type.isNotEmpty() -> intent.type = type
        }
        spec.optJSONObject("extras")?.let { extras ->
            extras.keys().forEach { key ->
                when (val v = extras.get(key)) {
                    is Boolean -> intent.putExtra(key, v)
                    is Int -> intent.putExtra(key, v)
                    is Long -> intent.putExtra(key, v)
                    is Double -> intent.putExtra(key, v)
                    else -> intent.putExtra(key, v.toString())
                }
            }
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        spec.optJSONArray("flags")?.let { flags ->
            for (i in 0 until flags.length()) intent.addFlags(FLAGS[flags.getString(i)] ?: 0)
        }
        context.startActivity(intent)
        true
    } catch (e: Exception) {
        Log.e("kasetka", "launchIntent failed: $json", e)
        false
    }

    /** Reads a config file from /sdcard/kasetka (e.g. "library.json"), or null if missing. */
    @JavascriptInterface
    fun readConfig(name: String): String? {
        val file = File(configDir, name)
        if (!file.canonicalPath.startsWith(configDir.canonicalPath)) return null
        return if (file.isFile) file.readText() else null
    }

    /** HTTPS GET in the background (text, up to [MAX_TEXT]); the answer arrives through [onNet]. */
    @JavascriptInterface
    fun httpGet(url: String, id: String) {
        net.execute {
            val body = try {
                request(url)?.use { conn -> conn.inputStream.use { readUpTo(it, MAX_TEXT + 1) } }
            } catch (e: Exception) {
                Log.w("kasetka", "httpGet failed: $url", e); null
            }
            if (body == null || body.size > MAX_TEXT) onNet(id, false, "") else onNet(id, true, String(body, Charsets.UTF_8))
        }
    }

    /**
     * Downloads an HTTPS resource (up to [MAX_FILE]) to `dest`, relative to /sdcard/kasetka/ and only under
     * covers/ or data/ — never over config or extension code. Answers through [onNet] with the path relative to /sdcard.
     */
    @JavascriptInterface
    fun download(url: String, dest: String, id: String) {
        val target = File(configDir, dest).canonicalFile
        val allowed = listOf("covers", "data").any { target.path.startsWith(File(configDir, it).canonicalPath + File.separator) }
        if (!allowed) return onNet(id, false, "")
        net.execute {
            val ok = try {
                request(url)?.use { conn ->
                    target.parentFile?.mkdirs()
                    val tmp = File(target.path + ".part")
                    val size = conn.inputStream.use { input -> tmp.outputStream().use { input.copyTo(it) } }
                    if (size > MAX_FILE) tmp.delete() else tmp.renameTo(target)
                    size <= MAX_FILE
                } ?: false
            } catch (e: Exception) {
                Log.w("kasetka", "download failed: $url", e); false
            }
            onNet(id, ok, if (ok) target.relativeTo(storage.canonicalFile).path else "")
        }
    }

    /** An open connection with a 2xx answer, or null. HTTPS only. */
    private fun request(url: String): AutoCloseableConnection? {
        if (!url.startsWith("https://")) return null
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.connectTimeout = 10_000
        conn.readTimeout = 20_000
        conn.setRequestProperty("User-Agent", "kasetka-launcher")
        if (conn.responseCode !in 200..299) {
            conn.disconnect(); return null
        }
        return AutoCloseableConnection(conn)
    }

    private class AutoCloseableConnection(val conn: HttpURLConnection) : AutoCloseable {
        val inputStream get() = conn.inputStream
        override fun close() = conn.disconnect()
    }

    private val net = Executors.newFixedThreadPool(3)

    private fun readUpTo(input: java.io.InputStream, limit: Int): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        val buf = ByteArray(64 * 1024)
        while (out.size() < limit) {
            val n = input.read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
        }
        return out.toByteArray()
    }

    private fun categoryName(info: ApplicationInfo): String? {
        @Suppress("DEPRECATION")
        if (info.flags and ApplicationInfo.FLAG_IS_GAME != 0) return "game"
        return when (info.category) {
            ApplicationInfo.CATEGORY_GAME -> "game"
            ApplicationInfo.CATEGORY_AUDIO -> "audio"
            ApplicationInfo.CATEGORY_VIDEO -> "video"
            ApplicationInfo.CATEGORY_IMAGE -> "image"
            ApplicationInfo.CATEGORY_SOCIAL -> "social"
            ApplicationInfo.CATEGORY_NEWS -> "news"
            ApplicationInfo.CATEGORY_MAPS -> "maps"
            ApplicationInfo.CATEGORY_PRODUCTIVITY -> "productivity"
            ApplicationInfo.CATEGORY_ACCESSIBILITY -> "accessibility"
            else -> null
        }
    }

    private companion object {
        @Volatile
        var rootRefused = false
        val PACKAGE_NAME = Regex("^[A-Za-z]\\w*(\\.[A-Za-z]\\w*)+$")
        const val MAX_TEXT = 8 * 1024 * 1024
        const val MAX_FILE = 16L * 1024 * 1024

        val FLAGS = mapOf(
            "clear_task" to Intent.FLAG_ACTIVITY_CLEAR_TASK,
            "clear_top" to Intent.FLAG_ACTIVITY_CLEAR_TOP,
            "no_history" to Intent.FLAG_ACTIVITY_NO_HISTORY,
            "grant_read" to Intent.FLAG_GRANT_READ_URI_PERMISSION,
        )
    }
}
