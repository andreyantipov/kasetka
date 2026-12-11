package app.kasetka

import android.Manifest
import android.app.ActivityManager
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.provider.Settings
import org.json.JSONObject

/**
 * What this install of kasetka can do on this device. kasetka runs as a regular app or as a privileged system app
 * (the kasetka-system Magisk module); features that need more than a regular app check here.
 */
object Device {
    /** Installed as a privileged system app (or an update of one). */
    fun system(context: Context): Boolean =
        context.applicationInfo.flags and (ApplicationInfo.FLAG_SYSTEM or ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0

    /** Can see other apps' tasks and processes (REAL_GET_TASKS, privileged only): exact "open apps". */
    fun tasks(context: Context): Boolean =
        context.checkSelfPermission("android.permission.REAL_GET_TASKS") == PackageManager.PERMISSION_GRANTED

    /** kasetka's KeyService is on: the handheld's buttons and the in-game menu over games. */
    fun overlay(context: Context): Boolean =
        (Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: "")
            .contains("${context.packageName}/")

    fun json(context: Context): String = JSONObject()
        .put("system", system(context))
        .put("tasks", tasks(context))
        .put("overlay", overlay(context))
        .toString()

    /**
     * Apps open now, most recent first. With [tasks]: apps that have a task and a live process (an app that quit
     * itself, or that Android ended, is gone). Otherwise: what kasetka started and has not stopped ([Running]).
     */
    @Suppress("DEPRECATION")
    fun open(context: Context): List<String> {
        val launchable = { pkg: String -> pkg != context.packageName && context.packageManager.getLaunchIntentForPackage(pkg) != null }
        if (!tasks(context)) return Running.all(context).filter(launchable).sorted()
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val alive = am.runningAppProcesses.orEmpty().flatMap { it.pkgList.orEmpty().toList() }.toSet()
        return am.getRunningTasks(64)
            .mapNotNull { it.baseActivity?.packageName }
            .filter { it in alive && launchable(it) }
            .distinct()
    }

    /** The task of an open app, to bring it back exactly where it was (needs [tasks]). */
    @Suppress("DEPRECATION")
    fun taskOf(context: Context, pkg: String): Int? {
        if (!tasks(context)) return null
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        return am.getRunningTasks(64).firstOrNull { it.baseActivity?.packageName == pkg }?.taskId
    }

    /** Brings an open app to the front: its task when visible to us, else its launch intent (which resumes it too). */
    fun bringToFront(context: Context, pkg: String): Boolean {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        taskOf(context, pkg)?.let {
            am.moveTaskToFront(it, 0)
            return true
        }
        val intent = context.packageManager.getLaunchIntentForPackage(pkg) ?: return false
        context.startActivity(intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED))
        return true
    }

    /** Ends an app behind kasetka (a launcher may end background apps) and forgets it. */
    fun stop(context: Context, pkg: String) {
        (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).killBackgroundProcesses(pkg)
        Running.remove(context, pkg)
    }
}
