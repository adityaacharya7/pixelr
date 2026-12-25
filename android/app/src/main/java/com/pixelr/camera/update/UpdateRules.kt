package com.pixelr.camera.update

import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

/** code is what updater.js acts on; the message is only for logs. */
class UpdateException(val code: String, message: String, cause: Throwable? = null) : Exception(message, cause)

data class UpdateInfo(
    val version: String,
    val versionCode: Long,
    val apkUrl: String,
    val sha256: String,
    val size: Long,
    val notes: String,
    val mandatory: Boolean,
    val beta: Boolean = false,
)

/** Where updates may come from and what a believable one looks like. No Android classes, so it can be tested on any computer. */
object UpdateRules {
    private const val RELEASES = "/adityaacharya7/pixelr/releases/download/"
    const val MANIFEST_URL = "https://github.com${RELEASES}latest/update.json"
    /** Test versions. Only looked at when someone asks for one. */
    const val BETA_URL = "https://github.com${RELEASES}beta/update.json"
    const val MAX_MANIFEST = 64L * 1024
    const val MAX_APK = 100L * 1024 * 1024

    /** This project's own release files. */
    fun isRelease(url: URL) = secure(url) && url.host.equals("github.com", true) && url.path.startsWith(RELEASES) && !url.path.contains("..")

    /** 13 for "1.0.27-beta.13", 0 for an ordinary release. */
    fun betaNumber(version: String) = Regex("-(?:beta|native)\\.(\\d{1,9})$").find(version)?.groupValues?.get(1)?.toLong() ?: 0

    /** A beta carries the number of the release it was built on, so the next release always replaces it. Among those, the later beta wins. */
    fun isNewer(i: UpdateInfo, version: String, code: Long) = i.versionCode > code || i.beta && i.versionCode == code && betaNumber(i.version) > betaNumber(version)

    /** GitHub passes downloads on to its own file servers; nowhere else is followed. */
    fun isHop(url: URL) = isRelease(url) || secure(url) && url.host.lowercase().endsWith(".githubusercontent.com")

    private fun secure(url: URL) = url.protocol == "https" && url.userInfo == null && (url.port == -1 || url.port == 443)

    fun check(i: UpdateInfo): UpdateInfo {
        val url = try { URL(i.apkUrl) } catch (e: IOException) { throw UpdateException("MANIFEST", "bad address", e) }
        val problem = when {
            !Regex("[0-9A-Za-z.\\-]{1,32}").matches(i.version) -> "version"
            i.versionCode !in 1..Int.MAX_VALUE.toLong() -> "versionCode"
            !Regex("[0-9a-fA-F]{64}").matches(i.sha256) -> "sha256"
            i.size < 0 || i.size > MAX_APK -> "size"
            !isRelease(url) || !url.path.endsWith(".apk") -> "apkUrl"
            else -> return i
        }
        throw UpdateException("MANIFEST", "the release information has a bad $problem")
    }
}

/** One download that can be cancelled from another thread. */
class Download(private val allowed: (URL) -> Boolean, private val connectMs: Int = 15_000, private val readMs: Int = 30_000) {
    @Volatile var cancelled = false
        private set
    @Volatile private var connection: HttpURLConnection? = null

    /** Returns at once; closing the connection can take a moment, so that happens on its own. */
    fun cancel() { cancelled = true; connection?.let { c -> thread(isDaemon = true) { c.disconnect() } } }

    private fun stopIfCancelled() { if (cancelled) throw UpdateException("CANCELLED", "cancelled") }

    /** Copies address into out and returns its SHA-256. expected is the size to show progress against if the server doesn't say. */
    fun run(address: String, out: OutputStream, max: Long, expected: Long = 0, progress: (Long, Long) -> Unit = { _, _ -> }): String {
        try {
            var url = URL(address)
            for (hop in 0..5) {
                stopIfCancelled()
                if (!allowed(url)) throw UpdateException("UNTRUSTED", "not an allowed address: ${url.host}")
                val c = url.openConnection() as HttpURLConnection
                connection = c
                try {
                    c.instanceFollowRedirects = false; c.connectTimeout = connectMs; c.readTimeout = readMs; c.useCaches = false
                    c.setRequestProperty("Accept-Encoding", "identity"); c.setRequestProperty("User-Agent", "Pixelr-Updater")
                    val status = c.responseCode
                    if (status in 300..399) { url = URL(url, c.getHeaderField("Location") ?: throw UpdateException("SERVER", "redirect to nowhere")); continue }
                    if (status != 200) throw UpdateException("SERVER", "HTTP $status")
                    val length = c.getHeaderField("Content-Length")?.toLongOrNull() ?: -1L
                    if (length > max) throw UpdateException("SIZE", "$length bytes is too big")
                    val total = if (length > 0) length else expected
                    val hash = MessageDigest.getInstance("SHA-256"); val buffer = ByteArray(64 * 1024); var done = 0L
                    c.inputStream.use { input ->
                        while (true) {
                            stopIfCancelled()
                            val n = input.read(buffer); if (n < 0) break
                            done += n; if (done > max) throw UpdateException("SIZE", "more than $max bytes")
                            hash.update(buffer, 0, n)
                            try { out.write(buffer, 0, n) } catch (e: IOException) { throw UpdateException("SPACE", "can't write", e) }
                            progress(done, total)
                        }
                    }
                    if (length >= 0 && done != length) throw UpdateException("NETWORK", "the connection ended early")
                    return hash.digest().joinToString("") { "%02x".format(it) }
                } finally { c.disconnect(); connection = null }
            }
            throw UpdateException("SERVER", "too many redirects")
        } catch (e: Exception) {
            stopIfCancelled() // cancelling closes the connection, which can look like any other failure
            throw when (e) {
                is UpdateException -> e
                is SocketTimeoutException -> UpdateException("TIMEOUT", "timed out", e)
                else -> UpdateException("NETWORK", e.message ?: "no connection", e)
            }
        }
    }
}

/** Removes everything in the folder, whatever state it was left in. */
fun emptyFolder(dir: File) { dir.listFiles()?.forEach { it.deleteRecursively() } }
