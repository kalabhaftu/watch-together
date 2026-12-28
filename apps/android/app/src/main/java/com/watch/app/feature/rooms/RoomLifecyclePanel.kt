package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

/** Shows the server's expiry and owner lifecycle actions. */
@Composable
fun RoomLifecyclePanel(roomId: String, httpClient: WatchHttpClient) {
    val repository = remember(httpClient) { RoomLifecycleRepository(httpClient) }
    val scope = rememberCoroutineScope()
    var lifecycle by remember(roomId) { mutableStateOf<RoomLifecycle?>(null) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    var reload by remember(roomId) { mutableIntStateOf(0) }

    LaunchedEffect(roomId, repository, reload) {
        busy = true
        error = null
        try {
            lifecycle = repository.load(roomId)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            lifecycle = null
            error = "Room lifetime could not be loaded."
        } finally {
            busy = false
        }
    }

    fun update(permanent: Boolean) {
        if (busy || lifecycle?.canManage != true || lifecycle?.expiresAt == null) return
        busy = true
        error = null
        scope.launch {
            try {
                lifecycle = if (permanent) repository.promote(roomId) else repository.extend(roomId)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                lifecycle = null
                error = "The change could not be confirmed. Reload to check the room lifetime."
            } finally {
                busy = false
            }
        }
    }

    val current = lifecycle
    val expiry = current?.expiresAt
    if (expiry != null || error != null || busy) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Room lifetime", style = MaterialTheme.typography.titleMedium)
            if (expiry != null) {
                val formatted = DateFormat.getDateTimeInstance().format(Date.from(expiry))
                Text("Temporary room. Expires $formatted.", style = MaterialTheme.typography.bodySmall)
                if (current.canManage && error == null) {
                    WatchSecondaryButton(text = "Make room permanent", enabled = !busy, onClick = { update(true) })
                    WatchSecondaryButton(text = "Extend to 24 hours from now", enabled = !busy, onClick = { update(false) })
                }
            }
            if (busy) Text("Checking room lifetime…", style = MaterialTheme.typography.bodySmall)
            error?.let {
                WatchBanner(message = it, isError = true)
                WatchSecondaryButton(text = "Reload lifetime", enabled = !busy, onClick = { reload++ })
            }
        }
    }
}
