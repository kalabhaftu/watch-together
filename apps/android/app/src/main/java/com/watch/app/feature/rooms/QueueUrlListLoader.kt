package com.watch.app.feature.rooms

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Dns
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.ByteArrayOutputStream
import java.net.InetAddress
import java.net.URI
import java.net.UnknownHostException
import java.nio.ByteBuffer
import java.nio.charset.StandardCharsets
import java.util.concurrent.TimeUnit

private const val MAX_LIST_BYTES = 41_000
private val localSuffix = Regex("(?:^|\\.)(?:localhost|local|localdomain|internal|lan|home|corp|private|intranet|test|invalid|example|onion|arpa)$", RegexOption.IGNORE_CASE)

/** Fetches a list selected by the user without Watch cookies or authorization headers. */
class QueueUrlListLoader {
    private val client = OkHttpClient.Builder()
        .followRedirects(false)
        .followSslRedirects(false)
        .callTimeout(15, TimeUnit.SECONDS)
        .dns(object : Dns {
            override fun lookup(hostname: String): List<InetAddress> {
                val addresses = Dns.SYSTEM.lookup(hostname)
                if (addresses.isEmpty() || addresses.any { !isPublicAddress(it) }) {
                    throw UnknownHostException("The list must be hosted on a public address.")
                }
                return addresses
            }
        })
        .build()

    suspend fun load(raw: String): String = withContext(Dispatchers.IO) {
        val value = raw.trim()
        val uri = runCatching { URI(value) }.getOrNull()
            ?: throw IllegalArgumentException("Enter a public HTTPS text-list URL.")
        val host = uri.host?.lowercase().orEmpty()
        val labels = host.split('.')
        require(value.length <= 2_048 && value.none { it.code < 32 || it.code == 127 } &&
            uri.scheme.equals("https", ignoreCase = true) && uri.rawUserInfo == null && uri.port == -1 &&
            uri.rawAuthority.equals(host, ignoreCase = true) &&
            uri.rawFragment == null && labels.size >= 2 && !localSuffix.containsMatchIn(host) &&
            labels.all { it.matches(Regex("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")) } &&
            labels.last().matches(Regex("(?:[a-z]{2,63}|xn--[a-z0-9-]+)"))) {
            "Use a public HTTPS URL without credentials, a port or a fragment."
        }
        val request = Request.Builder().url(value).header("Accept", "text/plain, text/uri-list").build()
        client.newCall(request).execute().use { response ->
            require(response.isSuccessful) { "The server did not return a text list." }
            val body = response.body ?: throw IllegalArgumentException("The text list was empty.")
            val type = body.contentType()?.let { "${it.type}/${it.subtype}" }
            require(type == null || type in setOf("text/plain", "text/uri-list", "application/octet-stream")) {
                "Use a plain text list."
            }
            require(body.contentLength() <= MAX_LIST_BYTES) { "The text list is too large." }
            val output = ByteArrayOutputStream()
            body.byteStream().use { input ->
                val buffer = ByteArray(4_096)
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    require(output.size() + count <= MAX_LIST_BYTES) { "The text list is too large." }
                    output.write(buffer, 0, count)
                }
            }
            val text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(output.toByteArray())).toString()
            require(text.none { (it.code < 32 && it !in "\t\r\n") || it.code == 127 }) { "The list contains invalid text." }
            require(text.lineSequence().count { it.isNotBlank() } in 1..20) { "The list must contain 1 to 20 links." }
            text
        }
    }
}

private fun isPublicAddress(address: InetAddress): Boolean {
    val bytes = address.address.map { it.toInt() and 255 }
    if (bytes.size == 16) {
        // Accept global unicast space and exclude the documentation prefix.
        return bytes[0] and 0xe0 == 0x20 && !(bytes[0] == 0x20 && bytes[1] == 0x01 && bytes[2] == 0x0d && bytes[3] == 0xb8)
    }
    if (bytes.size != 4) return false
    val (a, b, c) = bytes
    return a !in setOf(0, 10, 127) && a < 224 &&
        !(a == 100 && b in 64..127) && !(a == 169 && b == 254) && !(a == 172 && b in 16..31) &&
        !(a == 192 && (b == 168 || b == 0 || (b == 88 && c == 99))) &&
        !(a == 198 && (b in 18..19 || (b == 51 && c == 100))) && !(a == 203 && b == 0 && c == 113)
}
