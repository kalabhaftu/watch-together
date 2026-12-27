package com.watch.app.core.network

import okhttp3.HttpUrl.Companion.toHttpUrl
import java.security.MessageDigest

internal fun isWatchSessionCookie(name: String) = name == "__Host-watch_session" || name == "watch_session"

/** Identifies the current Watch session without persisting its credential in the profile cache. */
internal fun EncryptedCookieJar.sessionFingerprint(origin: String): String? {
    val cookie = loadForRequest(origin.toHttpUrl()).firstOrNull {
        isWatchSessionCookie(it.name)
    } ?: return null
    val digest = MessageDigest.getInstance("SHA-256").digest((origin + "\n" + cookie.value).toByteArray(Charsets.UTF_8))
    return digest.joinToString("") { "%02x".format(it) }
}
