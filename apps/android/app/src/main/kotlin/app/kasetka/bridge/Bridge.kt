package app.kasetka.bridge

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.os.Environment
import android.util.Log
import android.webkit.JavascriptInterface
import app.kasetka.Device
import app.kasetka.Running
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

    private val installer by lazy { Installer(context, onNet) }

    /** A file under /sdcard (relative path) that kasetka may change: not in kasetka/ (config, extensions) or Android/. */
    private fun shared(path: String): File? {
        val target = File(storage, path.trimStart('/')).canonicalFile
        val under = { dir: File -> target.path.startsWith(dir.canonicalPath + File.separator) }
        return target.takeIf { under(storage) && !under(configDir) && !under(File(storage, "Android")) }
    }

    /** Deletes a file (not a folder) under /sdcard, relative path; never in kasetka/ or Android/. */
    @JavascriptInterface
    fun deleteFile(path: String): Boolean {
        val file = shared(path) ?: return false
        return file.isFile && file.delete()
    }

    /**
     * Installs an APK that kasetka downloaded (a path relative to /sdcard, under kasetka/data/). Android asks the user
     * to confirm; the result comes through [onNet] with the package name.
     */
    @JavascriptInterface
    fun installApk(path: String, id: String) {
        val apk = File(storage, path.trimStart('/')).canonicalFile
        val data = File(configDir, "data").canonicalPath + File.separator
        if (!apk.path.startsWith(data) || !apk.name.endsWith(".apk") || !apk.isFile) return onNet(id, false, "")
        net.execute { installer.install(apk, id) }
    }

    /** Uninstalls an app; Android asks the user to confirm. The result comes through [onNet]. */
    @JavascriptInterface
    fun uninstallApp(packageName: String, id: String) {
        if (!PACKAGE_NAME.matches(packageName) || packageName == context.packageName) return onNet(id, false, "")
        installer.uninstall(packageName, id)
    }

    /**
     * Launchable apps with what Android knows about them:
     * `[{ package, label, category, system, icon }]`. `category` is the app's declared
     * `android:appCategory` ("game", "audio", "video", ... or null); `icon` is a URL served by
     * [IconHandler].
     */
    /**
     * A short vibration for a UI step, from the device's predefined effects (the Pocket Micro has TICK, CLICK,
     * HEAVY_CLICK, DOUBLE_CLICK, no amplitude control): "tick", "click", "heavy", "double". Off when the system's
     * touch feedback setting is off.
     */
    private val connectivity get() = Connectivity.get(context)

    /** Bluetooth state as JSON (see [Connectivity.bluetooth]). */
    @JavascriptInterface fun bluetooth(): String = connectivity.bluetooth().toString()
    @JavascriptInterface fun bluetoothEnable(on: Boolean): Boolean = connectivity.bluetoothEnable(on)
    @JavascriptInterface fun bluetoothScan(on: Boolean): Boolean = connectivity.bluetoothScan(on)
    @JavascriptInterface fun bluetoothPair(address: String): Boolean = connectivity.bluetoothPair(address)
    @JavascriptInterface fun bluetoothConnect(address: String): Boolean = connectivity.bluetoothConnect(address)
    @JavascriptInterface fun bluetoothDisconnect(address: String): Boolean = connectivity.bluetoothDisconnect(address)
    @JavascriptInterface fun bluetoothForget(address: String): Boolean = connectivity.bluetoothForget(address)

    /** Wi-Fi state as JSON (see [Connectivity.wifi]). */
    @JavascriptInterface fun wifi(): String = connectivity.wifi().toString()
    @JavascriptInterface fun wifiEnable(on: Boolean): Boolean = connectivity.wifiEnable(on)
    @JavascriptInterface fun wifiScan(): Boolean = connectivity.wifiScan()
    @JavascriptInterface fun wifiConnect(ssid: String, password: String): Boolean = connectivity.wifiConnect(ssid, password)
    @JavascriptInterface fun wifiForget(ssid: String): Boolean = connectivity.wifiForget(ssid)

    /** The launcher's palette and design tokens (JSON), kept for the native cards drawn over games (NativeTheme). */
    @JavascriptInterface
    fun setTheme(json: String) = app.kasetka.input.NativeTheme.save(context, json)

    @JavascriptInterface
    fun haptic(kind: String) {
        if (android.provider.Settings.System.getInt(context.contentResolver, android.provider.Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) == 0) return
        val effect = when (kind) {
            "tick" -> android.os.VibrationEffect.EFFECT_TICK
            "heavy" -> android.os.VibrationEffect.EFFECT_HEAVY_CLICK
            "double" -> android.os.VibrationEffect.EFFECT_DOUBLE_CLICK
            else -> android.os.VibrationEffect.EFFECT_CLICK
        }
        val vibrator = context.getSystemService(android.os.Vibrator::class.java) ?: return
        if (vibrator.hasVibrator()) vibrator.vibrate(android.os.VibrationEffect.createPredefined(effect))
    }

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
        // Like a stock launcher: an app already open comes back where it was instead of starting again.
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED))
        Running.add(context, packageName)
        return true
    }

    /** JSON: what this install can do ({ system, tasks, overlay }), see [Device]. */
    @JavascriptInterface
    fun device(): String = Device.json(context)

    /** JSON array of the apps open now (exact as a system app, else what kasetka started), see [Device.open]. */
    @JavascriptInterface
    fun runningPackages(): String = JSONArray(Device.open(context)).toString()

    /** Ends an app left open behind kasetka. */
    @JavascriptInterface
    fun stopApp(packageName: String): Boolean {
        if (!PACKAGE_NAME.matches(packageName)) return false
        Device.stop(context, packageName)
        return true
    }

    /** Brings an open app back where it was. */
    @JavascriptInterface
    fun resumeApp(packageName: String): Boolean = PACKAGE_NAME.matches(packageName) && Device.bringToFront(context, packageName)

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
        Running.add(context, spec.optString("package"))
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
     * Downloads an HTTPS resource (up to [MAX_FILE]) to `dest`: relative to /sdcard/kasetka/ and only under covers/ or
     * data/; or, starting with "/", relative to /sdcard (e.g. a game into a ROM folder) but never into kasetka/ itself
     * (config, extension code) or Android/. Answers through [onNet] with the path relative to /sdcard.
     */
    @JavascriptInterface
    fun download(url: String, dest: String, id: String) {
        val target = if (dest.startsWith("/")) shared(dest) else File(configDir, dest).canonicalFile.takeIf { t ->
            listOf("covers", "data").any { t.path.startsWith(File(configDir, it).canonicalPath + File.separator) }
        }
        if (target == null) return onNet(id, false, "")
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
            Log.w("kasetka", "HTTP ${conn.responseCode}: $url")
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
        val PACKAGE_NAME = Regex("^[A-Za-z]\\w*(\\.[A-Za-z]\\w*)+$")
        const val MAX_TEXT = 8 * 1024 * 1024
        const val MAX_FILE = 64L * 1024 * 1024

        val FLAGS = mapOf(
            "clear_task" to Intent.FLAG_ACTIVITY_CLEAR_TASK,
            "clear_top" to Intent.FLAG_ACTIVITY_CLEAR_TOP,
            "no_history" to Intent.FLAG_ACTIVITY_NO_HISTORY,
            "grant_read" to Intent.FLAG_GRANT_READ_URI_PERMISSION,
        )
    }
}
