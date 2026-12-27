package com.watch.app.core.network

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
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
import java.security.KeyStore
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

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
                val plain = decrypt(encoded)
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
        val payload = encrypt(json.encodeToString(snapshot))
        context.cookieDataStore.edit { prefs -> prefs[prefKey] = payload }
        Unit
    }

    private fun getOrCreateKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val alias = "watch_cookie_jar_key"
        val existing = ks.getKey(alias, null) as? SecretKey
        if (existing != null) return existing
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(
                alias,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return gen.generateKey()
    }

    private fun encrypt(plainText: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        val encrypted = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
        val ivB64 = Base64.encodeToString(iv, Base64.NO_WRAP)
        val dataB64 = Base64.encodeToString(encrypted, Base64.NO_WRAP)
        return "$ivB64:$dataB64"
    }

    private fun decrypt(payload: String): String {
        val parts = payload.split(':', limit = 2)
        require(parts.size == 2) { "Malformed encrypted cookie payload" }
        val iv = Base64.decode(parts[0], Base64.NO_WRAP)
        val encrypted = Base64.decode(parts[1], Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
        return String(cipher.doFinal(encrypted), Charsets.UTF_8)
    }
}
