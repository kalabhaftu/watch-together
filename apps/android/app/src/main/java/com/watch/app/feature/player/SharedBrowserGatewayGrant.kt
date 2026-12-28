package com.watch.app.feature.player

import com.watch.app.BuildConfig
import com.watch.app.core.contracts.SharedBrowserJoinResponse
import kotlinx.serialization.json.Json
import okhttp3.Cookie
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Response
import java.time.Instant

/** A short-lived grant delivered by the authenticated API, scoped to the announced gateway. */
internal class BrowserConnection(
    val url: String,
    val grant: Cookie,
    val expiresAtMillis: Long,
    val controller: Boolean,
)

private fun singleGrantHeader(response: Response, name: String): String {
    val values = response.headers.values(name)
    require(values.size == 1 && values.single().length <= 2048) { "The browser gateway grant is invalid." }
    return values.single()
}

private fun gatewayOrigin(raw: String): String {
    require(Regex("https?://[^\\s/?#\\\\@]+").matches(raw)) { "The browser gateway origin is invalid." }
    val url = requireNotNull(raw.toHttpUrlOrNull()) { "The browser gateway origin is invalid." }
    val debugLoopback = BuildConfig.DEBUG && url.scheme == "http" && url.host in setOf("localhost", "127.0.0.1", "::1")
    require((url.isHttps || debugLoopback) && url.toString().removeSuffix("/") == raw &&
        url.username.isEmpty() && url.password.isEmpty() && url.encodedPath == "/" && url.query == null && url.fragment == null) {
        "The browser gateway origin is invalid."
    }
    return raw
}

private fun scopedGrant(raw: String, url: String, path: String): Cookie {
    val parts = raw.split(';').map(String::trim)
    val pair = parts.firstOrNull().orEmpty()
    require(Regex("watch_shared_browser=[A-Za-z0-9_-]{43}").matches(pair)) { "The browser gateway grant is invalid." }
    val attributes = mutableMapOf<String, String?>()
    for (part in parts.drop(1)) {
        val name = part.substringBefore('=').lowercase(java.util.Locale.ROOT)
        require(name !in attributes && name in setOf("path", "httponly", "samesite", "secure", "max-age", "expires")) {
            "The browser gateway grant is invalid."
        }
        attributes[name] = if ('=' in part) part.substringAfter('=') else null
    }
    require(attributes["path"] == path && attributes.containsKey("httponly") && attributes["httponly"] == null &&
        attributes["samesite"].equals("strict", ignoreCase = true) &&
        (attributes["max-age"]?.toLongOrNull() ?: 0L) in 1..3600 && !attributes["expires"].isNullOrBlank() &&
        (!attributes.containsKey("secure") || attributes["secure"] == null)) { "The browser gateway grant is invalid." }
    val origin = requireNotNull(url.toHttpUrlOrNull())
    val cookie = requireNotNull(Cookie.parse(origin, raw)) { "The browser gateway grant is invalid." }
    require(cookie.hostOnly && cookie.httpOnly && cookie.path == path && (!origin.isHttps || cookie.secure) &&
        cookie.expiresAt > System.currentTimeMillis()) { "The browser gateway grant is invalid." }
    return cookie
}

internal fun readBrowserConnection(response: Response, json: Json, path: String, controller: Boolean): BrowserConnection {
    val origin = gatewayOrigin(singleGrantHeader(response, "X-Watch-Shared-Browser-Origin"))
    val url = origin + path
    val grant = scopedGrant(singleGrantHeader(response, "Set-Cookie"), url, path)
    val body = requireNotNull(response.body) { "Empty browser credential." }
    val source = body.source()
    require(!source.request(16_385)) { "The browser gateway grant is too large." }
    val result = json.decodeFromString<SharedBrowserJoinResponse>(source.readUtf8())
    require(result.gatewayPath == path) { "The server returned an invalid browser gateway." }
    val expiresAt = runCatching { Instant.parse(result.expiresAt).toEpochMilli() }.getOrNull() ?: 0L
    val remaining = expiresAt - System.currentTimeMillis()
    require(remaining in 1..3_600_000L) { "The browser connection has expired." }
    return BrowserConnection(url, grant, expiresAt, controller)
}
