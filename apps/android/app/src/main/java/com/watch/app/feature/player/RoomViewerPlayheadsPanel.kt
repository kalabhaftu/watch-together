package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.design.WatchSecondaryButton
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/** Sharing is opt-in and stops when the player panel leaves the foreground. */
@Composable
fun RoomViewerPlayheadsPanel(roomId: String, player: PlayerUiState, http: WatchHttpClient) {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val repository = remember(http) { RoomViewerPlayheadsRepository(http) }
    val sharingLock = remember(roomId) { Mutex() }
    val currentPlayer by rememberUpdatedState(player)
    var enabled by remember(roomId) { mutableStateOf(false) }
    var data by remember(roomId) { mutableStateOf<ViewerPlayheads?>(null) }
    var unavailable by remember(roomId) { mutableStateOf(false) }
    var showViewers by remember(roomId) { mutableStateOf(false) }
    var expanded by remember(roomId) { mutableStateOf(false) }

    LaunchedEffect(roomId, enabled, lifecycle, repository) {
        if (!enabled) {
            data = null
            unavailable = false
            return@LaunchedEffect
        }
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            sharingLock.withLock {
                var published = false
                try {
                    while (isActive) {
                        val state = currentPlayer
                        val snapshot = state.snapshot
                        val revision = snapshot?.revision?.takeIf { it > 0 && snapshot.streamSessionId == null }
                        val position = state.positionMs.takeIf {
                            state.userLoadedCurrentSource && state.isSeekable && state.durationMs > 0 &&
                                it in 0..minOf(state.durationMs, 604_800_000L)
                        }
                        try {
                            if (position == null || revision == null) {
                                if (published) {
                                    repository.clear(roomId)
                                    published = false
                                }
                            }
                            data = when {
                                revision == null -> null
                                position != null -> {
                                    // A lost response may still have published the report.
                                    published = true
                                    repository.publish(roomId, revision, position)
                                }
                                else -> repository.read(roomId, revision)
                            }
                            unavailable = false
                        } catch (e: CancellationException) {
                            throw e
                        } catch (_: Exception) {
                            data = null
                            unavailable = true
                        }
                        delay(5_000)
                    }
                } finally {
                    if (published) withContext(NonCancellable) {
                        // Reports also expire after 15 seconds if cleanup cannot reach the API.
                        withTimeoutOrNull(3_000) { runCatching { repository.clear(roomId) } }
                    }
                    data = null
                }
            }
        }
    }

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        TextButton(onClick = { expanded = !expanded }) { Text("Viewer playheads") }
        if (expanded) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Share my playback position", style = MaterialTheme.typography.titleSmall)
                Switch(checked = enabled, onCheckedChange = { enabled = it })
            }
            Text("Other room members can see your position while sharing is enabled. Reports expire after 15 seconds.",
                style = MaterialTheme.typography.bodySmall)
        }
        if (expanded && enabled) {
            if (unavailable) Text("Viewer playheads are temporarily unavailable.")
            data?.takeIf { it.revision == player.snapshot?.revision && player.snapshot.streamSessionId == null }?.let { reports ->
                Text(reports.groupPositionMs?.let { "Group position ${formatPlayhead(it)}" } ?: "No positions shared yet.")
                if (reports.viewers.isNotEmpty()) WatchSecondaryButton(text = "View members' positions", onClick = { showViewers = true })
            }
        }
    }
    if (enabled && showViewers) {
        AlertDialog(
            onDismissRequest = { showViewers = false },
            title = { Text("Viewer positions") },
            text = {
                Column(Modifier.heightIn(max = 320.dp).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    data?.takeIf { it.revision == player.snapshot?.revision }?.viewers?.forEach { viewer ->
                        Text("Member ${viewer.userId.take(8)} · ${formatPlayhead(viewer.positionMs)}")
                    }
                }
            },
            confirmButton = { WatchSecondaryButton(text = "Close", onClick = { showViewers = false }) },
        )
    }
}

private fun formatPlayhead(positionMs: Long): String {
    val seconds = positionMs / 1_000
    val hours = seconds / 3_600
    val minutes = seconds / 60 % 60
    val remainder = (seconds % 60).toString().padStart(2, '0')
    return if (hours > 0) "$hours:${minutes.toString().padStart(2, '0')}:$remainder" else "$minutes:$remainder"
}
