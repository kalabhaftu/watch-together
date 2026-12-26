package com.watch.app.feature.social

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlin.coroutines.coroutineContext

/** Keep the signed-in account online while the app is visible. */
@Composable
fun AccountPresenceHeartbeat(userId: String, http: WatchHttpClient) {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(userId, http, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (coroutineContext.isActive) {
                try {
                    http.postJson<Map<String, String>, Unit>("/presence/heartbeat", emptyMap())
                } catch (_: ApiException) {
                    // Presence is best effort. The next foreground heartbeat can recover.
                }
                delay(30_000)
            }
        }
    }
}
