package com.watch.app.core.network

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap

private val Context.cookieDataStore by preferencesDataStore(name = "watch_secure_cookies")

/**
 * Persistent OkHttp CookieJar encrypted at rest via Android Keystore AES-256-GCM.
 * Keeps session and guest cookies out of plaintext storage while matching API HttpOnly cookie auth.
 */
class EncryptedCookieJar(private val context: Context) : CookieJar {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val json = Json { ignoreUnknownKeys = true }
    private val prefKey = stringPreferencesKey("encrypted_cookie_blob")
    private val store = ConcurrentHashMap<String, MutableList<Cookie>>()
    private val persistenceMutex = Mutex()

    @Volatile
    private var loaded = false

    @Serializable
    private data class StoredCookie(
        val name: String,
        val value: String,
        val expiresAt: Long,
        val domain: String,
        val path: String,
        val secure: Boolean,
        val httpOnly: Boolean,
        val hostOnly: Boolean,
    )

    init {
        runBlocking(Dispatchers.IO) {
            ensureLoaded()
        }
    }

    private suspend fun ensureLoaded() {
        if (loaded) return
        val prefs = context.cookieDataStore.data.first()
        val encoded = prefs[prefKey]
        if (!encoded.isNullOrBlank()) {
            runCatching {
                val plain = WatchEncryptedPayload.decrypt(encoded)
                val items = json.decodeFromString<List<StoredCookie>>(plain)
                val now = System.currentTimeMillis()
                for (item in items) {
                    if (item.expiresAt <= now) continue
                    val builder = Cookie.Builder()
                        .name(item.name)
                        .value(item.value)
                        .expiresAt(item.expiresAt)
                        .path(item.path)
                        .apply {
                            if (item.hostOnly) hostOnlyDomain(item.domain) else domain(item.domain)
                            if (item.secure) secure()
                            if (item.httpOnly) httpOnly()
                        }
                    val cookie = builder.build()
                    store.getOrPut(cookie.domain) { mutableListOf() }.add(cookie)
                }
            }
        }
        loaded = true
    }

    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        if (cookies.isEmpty()) return
        val now = System.currentTimeMillis()
        synchronized(store) {
            for (cookie in cookies) {
                val list = store.getOrPut(cookie.domain) { mutableListOf() }
                list.removeAll { it.name == cookie.name && it.path == cookie.path }
                if (cookie.expiresAt > now) {
                    list.add(cookie)
                }
            }
        }
        persistNow()
    }

    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val now = System.currentTimeMillis()
        val result = mutableListOf<Cookie>()
        var expiredRemoved = false
        synchronized(store) {
            val iterator = store.entries.iterator()
            while (iterator.hasNext()) {
                val (_, list) = iterator.next()
                val cookieIter = list.iterator()
                while (cookieIter.hasNext()) {
                    val c = cookieIter.next()
                    if (c.expiresAt <= now) {
                        cookieIter.remove()
                        expiredRemoved = true
                    } else if (c.matches(url)) {
                        result.add(c)
                    }
                }
            }
        }
        if (expiredRemoved) persistAsync()
        return result
    }

    fun clearAll() {
        synchronized(store) { store.clear() }
        persistNow()
    }

    fun clearWatchSession() {
        synchronized(store) {
            store.values.forEach { cookies -> cookies.removeAll { isWatchSessionCookie(it.name) } }
        }
        persistNow()
    }

    fun cookieHeaderFor(url: HttpUrl): String? {
        val matching = loadForRequest(url)
        if (matching.isEmpty()) return null
        return matching.joinToString("; ") { "${it.name}=${it.value}" }
    }

    private fun persistNow() {
        try {
            runBlocking(Dispatchers.IO) { persistCookies() }
        } catch (e: Exception) {
            throw IOException("Unable to save the secure session on this device.", e)
        }
    }

    private fun persistAsync() {
        scope.launch { runCatching { persistCookies() } }
    }

    private suspend fun persistCookies() = persistenceMutex.withLock {
        val snapshot = synchronized(store) {
            store.values.flatten().map {
                StoredCookie(
                    name = it.name,
                    value = it.value,
                    expiresAt = it.expiresAt,
                    domain = it.domain,
                    path = it.path,
                    secure = it.secure,
                    httpOnly = it.httpOnly,
                    hostOnly = it.hostOnly,
                )
            }
        }
        val payload = WatchEncryptedPayload.encrypt(json.encodeToString(snapshot))
        context.cookieDataStore.edit { prefs -> prefs[prefKey] = payload }
        Unit
    }

}
