package com.watch.app.feature.library

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.MediaAsset
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.launch

@Composable
fun ShareToRoomDialog(
    asset: MediaAsset,
    repository: MediaLibraryRepository,
    onShared: (RoomSummary) -> Unit,
    onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(true) }
    var sharingRoomId by remember { mutableStateOf<String?>(null) }
    var rooms by remember { mutableStateOf<List<RoomSummary>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    val availability = rememberRoomShareAvailability(listOf(asset), repository)
    val shareable = hasNativeRoomPlayback(asset) || availability[asset.id] == RoomShareAvailability.READY

    LaunchedEffect(asset.id) {
        loading = true
        try {
            rooms = repository.listRooms().filter { it.role.equals("owner", ignoreCase = true) }
        } catch (e: ApiException) {
            error = e.message
        } finally {
            loading = false
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Share to room queue") },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 360.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (error != null) WatchBanner(message = error!!, isError = true)
                if (!shareable) {
                    Text(
                        when (availability[asset.id]) {
                            RoomShareAvailability.PROCESSING -> "Preparing this video for room sharing…"
                            RoomShareAvailability.UNAVAILABLE -> "Room sharing requires a ready playback version."
                            else -> "Checking room sharing availability…"
                        },
                        color = WatchColors.textSecondary,
                    )
                }
                if (loading) {
                    CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
                } else if (rooms.isEmpty()) {
                    Text("You don’t own a room yet. Create one to share this video.", color = WatchColors.textSecondary)
                } else {
                    rooms.forEach { room ->
                        WatchSurfaceCard(
                            modifier = Modifier.clickable(enabled = shareable && sharingRoomId == null) {
                                scope.launch {
                                    sharingRoomId = room.id
                                    error = null
                                    try {
                                        repository.shareAssetToRoom(room.id, asset.id)
                                        onShared(room)
                                    } catch (e: ApiException) {
                                        error = e.message
                                    } finally {
                                        sharingRoomId = null
                                    }
                                }
                            },
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(room.name, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        "${room.role} · ${room.memberCount}/${room.maxMembers}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = WatchColors.textMuted,
                                    )
                                }
                                if (sharingRoomId == room.id) {
                                    CircularProgressIndicator(modifier = Modifier.padding(4.dp), strokeWidth = 2.dp)
                                } else {
                                    WatchIcon(WatchIcons.ArrowRight01, null, size = 18.dp, tint = WatchColors.textMuted)
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {},
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = WatchColors.textSecondary) }
        },
    )
}
