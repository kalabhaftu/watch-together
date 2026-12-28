package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.clickable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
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
    val currentSnapshot = player.snapshot ?: return
    if (currentSnapshot.streamSessionId != null || currentSnapshot.revision <= 0) return
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val repository = remember(http) { RoomViewerPlayheadsRepository(http) }
    val sharingLock = remember(roomId) { Mutex() }
    val currentPlayer by rememberUpdatedState(player)
    var enabled by remember(roomId) { mutableStateOf(false) }
    var data by remember(roomId) { mutableStateOf<ViewerPlayheads?>(null) }
    var unavailable by remember(roomId) { mutableStateOf(false) }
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

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 40.dp).clickable(role = Role.Button) { expanded = !expanded },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text("Viewer playheads", style = MaterialTheme.typography.labelLarge)
            WatchIcon(if (expanded) WatchIcons.ArrowUp01 else WatchIcons.ArrowDown01, null, size = 18.dp)
        }
        if (expanded) {
            Row(
                Modifier.fillMaxWidth().heightIn(min = 40.dp).toggleable(
                    value = enabled, role = Role.Checkbox, onValueChange = { enabled = it },
                ),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Checkbox(checked = enabled, onCheckedChange = null)
                Text("Share my playback position", style = MaterialTheme.typography.bodyMedium)
            }
            Text("Other room members can see your position while sharing is enabled. Reports expire after 15 seconds.",
                style = MaterialTheme.typography.bodySmall)
            if (enabled) {
                if (unavailable) Text("Viewer playheads are temporarily unavailable.")
                val reports = data?.takeIf { it.revision == currentSnapshot.revision }
                if (reports == null && !unavailable) Text("Loading viewer playheads…")
                reports?.let {
                    Text(it.groupPositionMs?.let { position -> "Group position ${formatPlayhead(position)}." } ?: "No positions shared yet.")
                    it.viewers.forEach { viewer ->
                        Text("Member ${viewer.userId.take(8)} · ${formatPlayhead(viewer.positionMs)}",
                            style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

private fun formatPlayhead(positionMs: Long): String {
    val seconds = positionMs / 1_000
    val hours = seconds / 3_600
    val minutes = seconds / 60 % 60
    val remainder = (seconds % 60).toString().padStart(2, '0')
    return if (hours > 0) "$hours:${minutes.toString().padStart(2, '0')}:$remainder" else "$minutes:$remainder"
}
