package com.watch.app.feature.notifications.push

import com.watch.app.core.network.WatchHttpClient
import android.content.Context
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable

@Serializable
private data class PushStatus(val enabled: Boolean)

@Serializable
private data class PushToken(val token: String)

internal class AndroidPushRepository(private val http: WatchHttpClient) {
    suspend fun enabled(): Boolean = http.get<PushStatus>("/notifications/fcm/status").enabled

    suspend fun register(token: String) {
        http.postJson<PushToken, Unit>("/notifications/fcm/devices", PushToken(token))
    }

    /** Remove the association while the session is still valid. */
    suspend fun unregister(token: String) {
        http.deleteJson<PushToken, Unit>("/notifications/fcm/devices", PushToken(token))
    }
}

class PushSignOut(private val context: Context, private val http: WatchHttpClient) {
    suspend fun unregister() {
        if (!WatchFirebase.configured) return
        PushWork.cancel(context)
        // Logout must still work when push services or the network are unavailable.
        withTimeoutOrNull(4_000) {
            try {
                val repository = AndroidPushRepository(http)
                if (repository.enabled()) repository.unregister(WatchFirebase.token())
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Exception) {
                // The server accepts only generic hints and reassigns tokens on the next sign-in.
            }
        }
    }
}
