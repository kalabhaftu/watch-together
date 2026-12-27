package com.watch.app.feature.auth

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.watch.app.core.contracts.AccountSettings
import com.watch.app.core.contracts.PublicUser
import com.watch.app.core.network.WatchEncryptedPayload
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.sessionProfileDataStore by preferencesDataStore(name = "watch_session_profile")

@Serializable
private data class CachedSessionProfile(
    val sessionFingerprint: String,
    val user: PublicUser,
    val settings: AccountSettings?,
)

/** The encrypted profile is usable only with the same unexpired session cookie. */
class SessionProfileStore(context: Context) {
    private val app = context.applicationContext
    private val key = stringPreferencesKey("encrypted_profile")
    private val json = Json { ignoreUnknownKeys = true }

    suspend fun load(fingerprint: String): ViewerState.SignedIn? = withContext(Dispatchers.IO) {
        try {
            val encrypted = app.sessionProfileDataStore.data.first()[key] ?: return@withContext null
            val profile = json.decodeFromString<CachedSessionProfile>(WatchEncryptedPayload.decrypt(encrypted))
            if (profile.sessionFingerprint != fingerprint) null
            else ViewerState.SignedIn(profile.user, profile.settings, verified = false)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            null
        }
    }

    suspend fun save(fingerprint: String, user: PublicUser, settings: AccountSettings?) = withContext(Dispatchers.IO) {
        try {
            val payload = WatchEncryptedPayload.encrypt(json.encodeToString(CachedSessionProfile(fingerprint, user, settings)))
            app.sessionProfileDataStore.edit { it[key] = payload }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // A cache failure must not interrupt an authenticated session.
        }
        Unit
    }

    fun clear() {
        try {
            runBlocking(Dispatchers.IO) { app.sessionProfileDataStore.edit { it.remove(key) } }
        } catch (_: Exception) {
            // A removed session cookie also makes any remaining profile unusable.
        }
    }
}
