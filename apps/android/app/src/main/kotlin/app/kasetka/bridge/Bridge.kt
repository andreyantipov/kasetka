package app.kasetka.bridge

import android.content.Context
import android.content.Intent
import android.os.Environment
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * JS-facing API, exposed as `window.KasetkaNative`. Values cross the bridge as JSON strings;
 * apps/web/src/bridge.ts wraps them in typed functions.
 *
 * All configuration lives as plain files under /sdcard/kasetka so people, the CLI and AI agents
 * can edit it the same way (see docs/config.md).
 */
class Bridge(private val context: Context) {

    private val configDir: File
        get() = File(Environment.getExternalStorageDirectory(), "kasetka")

    /** Launchable Android apps: `[{ "package", "label" }]`. */
    @JavascriptInterface
    fun listApps(): String {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = JSONArray()
        pm.queryIntentActivities(intent, 0)
            .filter { it.activityInfo.packageName != context.packageName }
            .sortedBy { it.loadLabel(pm).toString().lowercase() }
            .forEach {
                apps.put(
                    JSONObject()
                        .put("package", it.activityInfo.packageName)
                        .put("label", it.loadLabel(pm).toString())
                )
            }
        return apps.toString()
    }

    /** Starts an installed Android app by package name. */
    @JavascriptInterface
    fun launchApp(packageName: String): Boolean {
        val intent = context.packageManager.getLaunchIntentForPackage(packageName) ?: return false
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
    }

    /** Reads a config file from /sdcard/kasetka (e.g. "library.json"), or null if missing. */
    @JavascriptInterface
    fun readConfig(name: String): String? {
        val file = File(configDir, name)
        if (!file.canonicalPath.startsWith(configDir.canonicalPath)) return null
        return if (file.isFile) file.readText() else null
    }
}
