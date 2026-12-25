package com.pixelr.camera.update

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.os.Build
import android.util.Log
import java.io.File
import java.io.IOException

private const val TAG = "PixelrUpdate"

/** Checks a downloaded APK and hands it to Android. One install at a time, shared by the plugin and the receiver below. */
object UpdateInstaller {
    private var session = -1
    private var confirm: Intent? = null

    /** Told about "confirm" (Android wants the person to agree), "cancelled", "failed" and "success". */
    @Volatile var listener: ((state: String, code: String?) -> Unit)? = null

    fun folder(context: Context) = File(context.noBackupFilesDir, "updates").apply { mkdirs() }

    @Suppress("DEPRECATION")
    fun versionCode(p: PackageInfo): Long = if (Build.VERSION.SDK_INT >= 28) p.longVersionCode else p.versionCode.toLong()

    fun installed(context: Context): PackageInfo = context.packageManager.getPackageInfo(context.packageName, signingFlag())

    @Suppress("DEPRECATION")
    private fun signingFlag() = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES

    /** Who signed it now, and every key it was signed with before. */
    @Suppress("DEPRECATION")
    private fun signers(p: PackageInfo): Pair<Set<Signature>, Set<Signature>> {
        if (Build.VERSION.SDK_INT >= 28) p.signingInfo?.let { s ->
            val now = s.apkContentsSigners.orEmpty().toSet()
            return now to if (s.hasMultipleSigners()) now else s.signingCertificateHistory.orEmpty().toSet()
        }
        return p.signatures.orEmpty().filterNotNull().toSet().let { it to it }
    }

    /** Android repeats these checks itself; doing them first gives a clear message and never starts an install that can't work. */
    @Suppress("DEPRECATION")
    fun verify(context: Context, apk: File, expected: UpdateInfo) {
        val pm = context.packageManager
        var found = pm.getPackageArchiveInfo(apk.path, signingFlag()) ?: throw UpdateException("INVALID", "not a readable APK")
        // some Android versions leave the signers of a file out unless asked the old way
        if (signers(found).first.isEmpty()) found = pm.getPackageArchiveInfo(apk.path, PackageManager.GET_SIGNATURES) ?: found
        if (found.packageName != context.packageName) throw UpdateException("PACKAGE", "it is ${found.packageName}")
        val mine = installed(context)
        if (versionCode(found) != expected.versionCode) throw UpdateException("VERSION", "it is ${versionCode(found)}, not ${expected.versionCode}")
        if (expected.beta && found.versionName != expected.version) throw UpdateException("VERSION", "it is ${found.versionName}, not ${expected.version}")
        if (!UpdateRules.isNewer(expected, mine.versionName ?: "", versionCode(mine))) throw UpdateException("VERSION", "not newer")
        val now = signers(mine).first; val (theirs, before) = signers(found)
        if (now.isEmpty() || theirs.isEmpty() || theirs != now && !before.containsAll(now)) throw UpdateException("SIGNATURE", "signed with a different key")
    }

    /** Copies the APK into Android's installer and asks for it to be installed over this app. */
    fun start(context: Context, apk: File) {
        val installer = context.packageManager.packageInstaller
        abandonAll(context)
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(context.packageName); params.setSize(apk.length())
        if (Build.VERSION.SDK_INT >= 26) params.setInstallReason(PackageManager.INSTALL_REASON_USER)
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED)
        var id = -1
        try {
            id = installer.createSession(params)
            installer.openSession(id).use { s ->
                s.openWrite("pixelr.apk", 0, apk.length()).use { out -> apk.inputStream().use { it.copyTo(out) }; s.fsync(out) }
                synchronized(this) { session = id; confirm = null }
                val result = Intent(context, UpdateStatusReceiver::class.java).setPackage(context.packageName)
                // Android fills in the outcome, so the intent has to be changeable; it can only reach our own receiver
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
                s.commit(PendingIntent.getBroadcast(context, id, result, flags).intentSender)
            }
        } catch (e: Exception) {
            if (id >= 0) runCatching { installer.abandonSession(id) }
            synchronized(this) { session = -1 }
            throw UpdateException(if (e is IOException) "SPACE" else "INSTALL", e.message ?: "can't install", e)
        }
    }

    /** Android's own confirmation screen, while there is one waiting. */
    @Synchronized fun waiting(): Intent? = confirm

    fun abandonAll(context: Context) {
        synchronized(this) { session = -1; confirm = null }
        val installer = context.packageManager.packageInstaller
        runCatching { installer.mySessions }.getOrDefault(emptyList()).forEach { runCatching { installer.abandonSession(it.sessionId) } }
    }

    internal fun onStatus(id: Int, status: Int, message: String?, ask: Intent?) {
        synchronized(this) {
            if (id != session) { Log.i(TAG, "ignoring status $status for old session $id"); return }
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION && ask != null) confirm = ask else { session = -1; confirm = null }
        }
        Log.i(TAG, "install status $status $message")
        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> if (ask != null) listener?.invoke("confirm", null) else listener?.invoke("failed", "INSTALL")
            PackageInstaller.STATUS_SUCCESS -> listener?.invoke("success", null)
            PackageInstaller.STATUS_FAILURE_ABORTED -> listener?.invoke("cancelled", null)
            else -> listener?.invoke("failed", when (status) {
                PackageInstaller.STATUS_FAILURE_BLOCKED -> "BLOCKED"
                PackageInstaller.STATUS_FAILURE_CONFLICT -> "SIGNATURE"
                PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> "INCOMPATIBLE"
                PackageInstaller.STATUS_FAILURE_INVALID -> "INVALID"
                PackageInstaller.STATUS_FAILURE_STORAGE -> "SPACE"
                else -> "INSTALL"
            })
        }
    }
}

/** Hears from Android how an install is going. After a successful one the app has been replaced, so this may run in the new version. */
class UpdateStatusReceiver : BroadcastReceiver() {
    @Suppress("DEPRECATION")
    override fun onReceive(context: Context, intent: Intent) {
        val ask = if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java) else intent.getParcelableExtra(Intent.EXTRA_INTENT)
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_SUCCESS) emptyFolder(UpdateInstaller.folder(context))
        UpdateInstaller.onStatus(intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1), status, intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE), ask)
    }
}
