package com.pixelr.camera.update

import android.content.Intent
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.Executors

/**
 * In-app updates. updater.js decides when to ask and what to show; this fetches, checks and installs.
 * The page never passes in an address: only what check() read from the project's own releases can be downloaded.
 */
@CapacitorPlugin(name = "AppUpdater")
class AppUpdaterPlugin : Plugin() {
    private enum class Stage { IDLE, DOWNLOADING, READY, INSTALLING }
    private class Job(val info: UpdateInfo, val file: File) { val download = Download(UpdateRules::isHop) }

    private val worker = Executors.newCachedThreadPool()
    private val lock = Any()
    private var stage = Stage.IDLE
    private var job: Job? = null
    @Volatile private var info: UpdateInfo? = null
    @Volatile private var resumed = true

    override fun load() {
        // a new page: whatever an earlier run left behind is no use any more
        UpdateInstaller.listener = ::onInstall
        worker.execute { clean() }
    }

    override fun handleOnResume() { resumed = true }
    override fun handleOnPause() { resumed = false }
    override fun handleOnDestroy() {
        UpdateInstaller.listener = null
        synchronized(lock) { job?.download?.cancel(); job?.file?.delete(); job = null; stage = Stage.IDLE }
        worker.shutdown()
    }

    private fun clean() {
        synchronized(lock) {
            if (stage != Stage.IDLE) return
            UpdateInstaller.abandonAll(context); emptyFolder(UpdateInstaller.folder(context))
        }
    }

    private fun fail(call: PluginCall, e: Exception) {
        val u = e as? UpdateException ?: UpdateException("INSTALL", e.message ?: "unexpected", e)
        Log.w(TAG, "${u.code}: ${u.message}", u.cause); call.reject(u.message, u.code)
    }

    /** The newest release, or with beta the newest test version, and what is installed now. */
    @PluginMethod
    fun check(call: PluginCall) {
        val beta = call.getBoolean("beta", false) == true
        worker.execute {
            try {
                val out = ByteArrayOutputStream()
                Download(UpdateRules::isHop).run(if (beta) UpdateRules.BETA_URL else UpdateRules.MANIFEST_URL, out, UpdateRules.MAX_MANIFEST)
                val mine = UpdateInstaller.installed(context); val code = UpdateInstaller.versionCode(mine)
                val found = try {
                    val j = JSONObject(out.toString("UTF-8"))
                    UpdateRules.check(UpdateInfo(j.getString("version"), j.getLong("versionCode"), j.getString("apkUrl"), j.getString("sha256").lowercase(), j.optLong("size", 0),
                        j.optString("releaseNotes").take(6000), !beta && (j.optBoolean("mandatory", false) || code < j.optLong("minVersionCode", 0)), beta))
                } catch (e: org.json.JSONException) { throw UpdateException("MANIFEST", "unreadable release information", e) }
                info = found
                call.resolve(JSObject().put("installedCode", code).put("installedVersion", mine.versionName ?: "")
                    .put("debug", context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
                    .put("version", found.version).put("versionCode", found.versionCode).put("size", found.size).put("notes", found.notes)
                    .put("mandatory", found.mandatory).put("beta", beta).put("newer", UpdateRules.isNewer(found, mine.versionName ?: "", code)))
            } catch (e: Exception) { fail(call, e) }
        }
    }

    /** Resolves once the APK is here and has passed every check. "progress" events carry done and total bytes. */
    @PluginMethod
    fun download(call: PluginCall) {
        val want = info ?: return call.reject("check first", "MANIFEST")
        val have = UpdateInstaller.installed(context)
        if (!UpdateRules.isNewer(want, have.versionName ?: "", UpdateInstaller.versionCode(have))) return call.reject("not newer", "VERSION")
        val mine: Job
        synchronized(lock) {
            if (stage == Stage.DOWNLOADING || stage == Stage.INSTALLING) return call.reject("already updating", "BUSY")
            job?.let { if (stage == Stage.READY && it.info == want && it.file.exists()) return call.resolve() }
            job?.file?.delete()
            mine = Job(want, File(UpdateInstaller.folder(context), "pixelr-${want.versionCode}-${System.nanoTime()}.apk")); job = mine; stage = Stage.DOWNLOADING
        }
        worker.execute {
            try {
                // room for this copy and for Android's
                if (mine.file.parentFile!!.usableSpace < maxOf(want.size, 8L shl 20) * 3) throw UpdateException("SPACE", "not enough free space")
                var told = 0L
                val hash = mine.file.outputStream().use { out ->
                    mine.download.run(want.apkUrl, out, UpdateRules.MAX_APK, want.size) { done, total ->
                        val now = System.nanoTime()
                        if (done == total || now - told > 80_000_000L) { told = now; notifyListeners("progress", JSObject().put("done", done).put("total", total)) }
                    }.also { out.fd.sync() }
                }
                if (hash != want.sha256) throw UpdateException("HASH", "the file doesn't match its checksum")
                UpdateInstaller.verify(context, mine.file, want)
                synchronized(lock) { if (job !== mine || mine.download.cancelled) throw UpdateException("CANCELLED", "cancelled"); stage = Stage.READY }
                call.resolve()
            } catch (e: Exception) {
                mine.file.delete()
                synchronized(lock) { if (job === mine) { job = null; stage = Stage.IDLE } }
                fail(call, e)
            }
        }
    }

    /** Stops whatever is going on and removes the files. Safe to call at any time. */
    @PluginMethod
    fun cancel(call: PluginCall) {
        synchronized(lock) { job?.download?.cancel(); job?.file?.delete(); job = null; stage = Stage.IDLE }
        worker.execute { clean(); call.resolve() }
    }

    @PluginMethod
    fun canInstall(call: PluginCall) { call.resolve(JSObject().put("allowed", allowed())) }

    @Suppress("DEPRECATION")
    private fun allowed() = if (Build.VERSION.SDK_INT >= 26) context.packageManager.canRequestPackageInstalls()
        else Settings.Secure.getInt(context.contentResolver, Settings.Secure.INSTALL_NON_MARKET_APPS, 1) == 1

    @PluginMethod
    fun openInstallSettings(call: PluginCall) {
        activity.runOnUiThread {
            val own = Uri.parse("package:${context.packageName}")
            val screens = listOfNotNull(if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, own) else null, Intent(Settings.ACTION_SECURITY_SETTINGS), Intent(Settings.ACTION_SETTINGS))
            // not every phone has every screen
            if (screens.any { runCatching { activity.startActivity(it) }.isSuccess }) call.resolve() else call.reject("no settings screen", "SETTINGS")
        }
    }

    /** Hands the checked APK to Android. How it goes arrives as "install" events. */
    @PluginMethod
    fun install(call: PluginCall) {
        if (!allowed()) return call.reject("not allowed to install", "PERMISSION")
        val mine: Job
        synchronized(lock) {
            if (stage != Stage.READY) return call.reject("nothing ready", if (stage == Stage.IDLE) "MISSING" else "BUSY")
            mine = job!!; stage = Stage.INSTALLING
        }
        worker.execute {
            try { UpdateInstaller.start(context, mine.file); call.resolve() }
            catch (e: Exception) { synchronized(lock) { if (job === mine) { job = null; stage = Stage.IDLE } }; fail(call, e) }
            finally { mine.file.delete() } // Android has its own copy now
        }
    }

    /** Shows Android's confirmation again if the person left it without answering. */
    @PluginMethod
    fun confirm(call: PluginCall) {
        val ask = UpdateInstaller.waiting() ?: return call.reject("nothing to confirm", "MISSING")
        activity.runOnUiThread { try { activity.startActivity(ask); call.resolve() } catch (e: Exception) { fail(call, e) } }
    }

    private fun onInstall(state: String, code: String?) {
        if (state == "confirm") {
            // Android doesn't let an app in the background open a screen; the page offers a button for that case
            if (resumed) UpdateInstaller.waiting()?.let { ask -> activity.runOnUiThread { runCatching { activity.startActivity(ask) }.onFailure { Log.w(TAG, "confirmation", it) } } }
        } else {
            synchronized(lock) { job = null; stage = Stage.IDLE }
            worker.execute { clean() }
        }
        notifyListeners("install", JSObject().put("state", state).put("code", code))
    }

    private companion object { const val TAG = "PixelrUpdate" }
}
