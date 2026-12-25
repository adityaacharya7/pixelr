package com.pixelr.camera.update

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

class UpdateRulesTest {
    private lateinit var server: ServerSocket
    private val file = ByteArray(700_000) { (it * 31).toByte() }
    private val hash = MessageDigest.getInstance("SHA-256").digest(file).joinToString("") { "%02x".format(it) }
    private val base get() = "http://127.0.0.1:${server.localPort}"
    private val good = UpdateInfo("1.0.25", 25, "https://github.com/adityaacharya7/pixelr/releases/download/latest/pixelr-1.0.25.apk", "a".repeat(64), 4_000_000, "", false)

    // a tiny web server: Android's test setup has no ready-made one
    @Before fun start() {
        server = ServerSocket(0, 20, InetAddress.getByName("127.0.0.1"))
        thread(isDaemon = true) { while (true) { val c = try { server.accept() } catch (_: Exception) { break }
            thread(isDaemon = true) { try { c.use {
                val path = it.getInputStream().bufferedReader().run { val first = readLine().split(" ")[1]; while (readLine().isNotEmpty()) { }; first }
                val out = it.getOutputStream(); fun say(s: String) = out.write("HTTP/1.1 $s\r\nConnection: close\r\n\r\n".toByteArray())
                val sized = "200 OK\r\nContent-Length: ${file.size}"
                when (path) {
                    "/ok" -> { say(sized); out.write(file) }
                    "/unsized" -> { say("200 OK"); out.write(file) }
                    "/moved" -> say("302 Found\r\nLocation: /ok")
                    "/loop" -> say("302 Found\r\nLocation: /loop")
                    "/away" -> say("302 Found\r\nLocation: http://localhost:1/x")
                    "/short" -> { say(sized); out.write(file, 0, 1000) }
                    "/stuck" -> { say(sized); out.write(file, 0, 1000); out.flush(); Thread.sleep(3000) }
                    else -> say("404 Not Found")
                }
                out.flush()
            } } catch (_: Exception) { } }
        } }
    }

    @After fun stop() = server.close()

    private fun get(path: String, max: Long = 1_000_000, d: Download = Download({ it.host == "127.0.0.1" }, 1000, 600), progress: (Long, Long) -> Unit = { _, _ -> }): Pair<String, ByteArray> {
        val out = ByteArrayOutputStream(); return d.run(base + path, out, max, 5, progress) to out.toByteArray()
    }

    private fun code(f: () -> Unit): String = try { f(); fail("should have failed"); "" } catch (e: UpdateException) { e.code }

    @Test fun downloadsWithProgressAndHash() {
        val seen = mutableListOf<Long>(); var total = 0L
        val (h, b) = get("/ok") { d, t -> seen += d; total = t }
        assertEquals(hash, h); assertTrue(file.contentEquals(b)); assertEquals(file.size.toLong(), seen.last()); assertEquals(file.size.toLong(), total); assertEquals(seen.sorted(), seen)
        assertEquals(hash, get("/moved").first); assertEquals(hash, get("/unsized").first)
    }

    @Test fun failsClearly() {
        assertEquals("SERVER", code { get("/missing") }); assertEquals("SERVER", code { get("/loop") })
        assertEquals("UNTRUSTED", code { get("/away") })
        assertEquals("NETWORK", code { get("/short") })
        assertEquals("TIMEOUT", code { get("/stuck") })
        assertEquals("SIZE", code { get("/ok", 1000) }); assertEquals("SIZE", code { get("/unsized", 1000) })
        server.close(); assertEquals("NETWORK", code { get("/ok") })
    }

    @Test fun cancels() {
        val d = Download({ true }, 1000, 5000); var took = Long.MAX_VALUE
        val t = thread { Thread.sleep(300); val from = System.nanoTime(); d.cancel(); took = System.nanoTime() - from }
        assertEquals("CANCELLED", code { get("/stuck", d = d) }); t.join(); assertTrue("$took", took < 200_000_000L)
        assertEquals("CANCELLED", code { get("/ok", d = d) })
    }

    @Test fun onlyOwnReleases() {
        for (u in listOf(good.apkUrl, UpdateRules.MANIFEST_URL)) assertTrue(u, UpdateRules.isRelease(URL(u)))
        for (u in listOf("http://github.com/adityaacharya7/pixelr/releases/download/latest/a.apk", "https://github.com/someone/pixelr/releases/download/latest/a.apk", "https://github.com.evil.example/adityaacharya7/pixelr/releases/download/a.apk",
            "https://github.com@evil.example/adityaacharya7/pixelr/releases/download/a.apk", "https://github.com/adityaacharya7/pixelr/releases/download/../../../../someone/a.apk", "https://github.com:8443/adityaacharya7/pixelr/releases/download/a.apk")) assertFalse(u, UpdateRules.isHop(URL(u)))
        assertTrue(UpdateRules.isHop(URL("https://release-assets.githubusercontent.com/x"))); assertFalse(UpdateRules.isHop(URL("https://evilgithubusercontent.com/x"))); assertFalse(UpdateRules.isHop(URL("http://release-assets.githubusercontent.com/x")))
    }

    @Test fun betasAndReleasesTakeTurns() {
        fun newer(v: String, code: Long, beta: Boolean, mine: String, mineCode: Long) = UpdateRules.isNewer(good.copy(version = v, versionCode = code, beta = beta), mine, mineCode)
        assertTrue(newer("1.0.27-beta.13", 27, true, "1.0.27", 27)); assertTrue(newer("1.0.27-beta.14", 27, true, "1.0.27-beta.13", 27)); assertTrue(newer("1.0.27-beta.13", 27, true, "1.0.27-native.12", 27))
        assertFalse(newer("1.0.27-beta.13", 27, true, "1.0.27-beta.13", 27)); assertFalse(newer("1.0.27-beta.9", 27, true, "1.0.27-beta.13", 27))
        assertTrue(newer("1.0.28", 28, false, "1.0.27-beta.13", 27)); assertFalse(newer("1.0.27", 27, false, "1.0.27-beta.13", 27)); assertFalse(newer("1.0.27-beta.99", 27, true, "1.0.28", 28))
        assertTrue(UpdateRules.isRelease(URL(UpdateRules.BETA_URL)))
    }

    @Test fun manifestMustMakeSense() {
        assertEquals(good, UpdateRules.check(good))
        for (bad in listOf(good.copy(version = "<b>"), good.copy(versionCode = 0), good.copy(sha256 = "abc"), good.copy(size = 1L shl 40), good.copy(apkUrl = "https://example.com/a.apk"), good.copy(apkUrl = "nope"), good.copy(apkUrl = UpdateRules.MANIFEST_URL)))
            assertEquals(bad.toString(), "MANIFEST", code { UpdateRules.check(bad) })
    }
}
