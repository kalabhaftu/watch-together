package com.watch.app.core.contracts

import java.net.URI
import java.net.URLDecoder

/** Keep the info hash and optional file index. Ignore user-supplied trackers and web seeds. */
internal fun readMagnetSource(value: String): String? = runCatching {
    if (value.length > 2048 || value.any { it.code < 32 || it.code == 127 }) return null
    val uri = URI(value)
    if (!uri.scheme.equals("magnet", true) || !uri.rawSchemeSpecificPart.startsWith("?") || uri.rawFragment != null) return null
    val params = uri.rawSchemeSpecificPart.drop(1).split('&').map {
        val parts = it.split('=', limit = 2)
        URLDecoder.decode(parts[0], "UTF-8") to URLDecoder.decode(parts.getOrElse(1) { "" }, "UTF-8")
    }
    val topics = params.filter { it.first == "xt" }.map { it.second }
    val indices = params.filter { it.first == "fileIndex" }.map { it.second }
    if (topics.size != 1 || indices.size > 1 || !topics[0].startsWith("urn:btih:", true)) return null
    val raw = topics[0].substring(9)
    val hash = when {
        raw.matches(Regex("[0-9a-fA-F]{40}")) -> raw.lowercase()
        raw.matches(Regex("[A-Za-z2-7]{32}")) -> {
            val alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
            var bits = 0
            var accumulator = 0
            val bytes = ArrayList<Byte>(20)
            for (char in raw.uppercase()) {
                accumulator = (accumulator shl 5) or alphabet.indexOf(char)
                bits += 5
                if (bits >= 8) {
                    bits -= 8
                    bytes.add(((accumulator shr bits) and 255).toByte())
                }
            }
            bytes.joinToString("") { "%02x".format(it.toInt() and 255) }
        }
        else -> return null
    }
    val index = indices.singleOrNull()
    if (index != null && (!index.matches(Regex("\\d{1,5}")) || index.toInt() > 10000)) return null
    "magnet:?xt=urn:btih:$hash" + (index?.let { "&fileIndex=${it.toInt()}" } ?: "")
}.getOrNull()
