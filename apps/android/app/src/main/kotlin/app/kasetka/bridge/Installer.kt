package app.kasetka.bridge

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.os.Build
import android.util.Log
import java.io.File
import java.util.concurrent.ConcurrentHashMap

/**
 * Installs and uninstalls apps through Android's PackageInstaller; [done] gets (request id, ok, package name) when it
 * is over. As a system app holding INSTALL_PACKAGES / DELETE_PACKAGES this happens without Android's dialogs (kasetka
 * confirms in its own UI); otherwise Android asks the user each time (and, the first time, to allow kasetka).
 */
class Installer(private val context: Context, private val done: (String, Boolean, String) -> Unit) {

    /** Session or request number -> (request id, package). */
    private val pending = ConcurrentHashMap<Int, Pair<String, String>>()
    private var next = 1

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, intent: Intent) {
            val key = intent.getIntExtra(EXTRA_KEY, -1)
            val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                @Suppress("DEPRECATION")
                val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return finish(key, false)
                context.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                return
            }
            if (status != PackageInstaller.STATUS_SUCCESS) {
                Log.w("kasetka", "package install/uninstall: $status ${intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
            }
            finish(key, status == PackageInstaller.STATUS_SUCCESS, intent.getStringExtra(PackageInstaller.EXTRA_PACKAGE_NAME))
        }
    }

    init {
        val filter = IntentFilter(ACTION)
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        else context.registerReceiver(receiver, filter)
    }

    private fun finish(key: Int, ok: Boolean, pkg: String? = null) {
        val (id, known) = pending.remove(key) ?: return
        done(id, ok, pkg ?: known)
    }

    private fun sender(key: Int) = PendingIntent.getBroadcast(
        context, key,
        Intent(ACTION).setPackage(context.packageName).putExtra(EXTRA_KEY, key),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
    ).intentSender

    fun install(apk: File, id: String) {
        val installer = context.packageManager.packageInstaller
        try {
            val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
            if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
            val session = installer.createSession(params)
            pending[session] = id to ""
            installer.openSession(session).use { s ->
                apk.inputStream().use { input ->
                    s.openWrite("base.apk", 0, apk.length()).use { out -> input.copyTo(out); s.fsync(out) }
                }
                s.commit(sender(session))
            }
        } catch (e: Exception) {
            Log.w("kasetka", "install failed: $apk", e)
            done(id, false, "")
        }
    }

    fun uninstall(packageName: String, id: String) {
        val key = synchronized(this) { -(next++) }
        pending[key] = id to packageName
        try {
            context.packageManager.packageInstaller.uninstall(packageName, sender(key))
        } catch (e: Exception) {
            Log.w("kasetka", "uninstall failed: $packageName", e)
            finish(key, false)
        }
    }

    private companion object {
        const val ACTION = "app.kasetka.PACKAGE_RESULT"
        const val EXTRA_KEY = "app.kasetka.key"
    }
}
