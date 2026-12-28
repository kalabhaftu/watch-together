package com.watch.app.feature.rooms

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.IconButton
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.watch.app.BuildConfig
import com.watch.app.core.contracts.QueueItem
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.feature.player.RoomPlaybackController
import com.watch.app.feature.library.isTmdbCatalogLink
import android.content.Intent
import android.net.Uri
import java.net.URI

private fun queueSourceLabel(source: String, roomId: String, videoId: String?): String {
    if (videoId != null) return "YouTube"
    if (source.startsWith("watch-local-file://")) return "Local video · matching file required"
    val uri = runCatching { URI(source) }.getOrNull() ?: return "Video link"
    val host = uri.host?.lowercase()?.trimEnd('.') ?: return "Video link"
    if (uri.scheme.equals("https", true) && uri.rawUserInfo == null && uri.rawQuery == null &&
        uri.rawFragment == null && listOf("themoviedb.org", "tmdb.org").any { host == it || host.endsWith(".$it") } &&
        Regex("/(movie|tv)/[1-9][0-9]{0,9}").matches(uri.path.orEmpty())) return "Catalog details"
    val roomMediaPath = Regex("/api/room-media/([^/]+)/([^/]+)/(playback|hls/master\\.m3u8)")
    val media = roomMediaPath.matchEntire(uri.path.orEmpty())
    if (uri.scheme in setOf("http", "https") && uri.rawUserInfo == null && uri.rawQuery == null &&
        uri.rawFragment == null && media?.groupValues?.get(1).equals(roomId, true)) return "Shared upload"
    return host
}

@Composable
internal fun QueueRowCard(
    index: Int,
    roomId: String,
    item: QueueItem,
    isCurrent: Boolean,
    isOwner: Boolean,
    busy: Boolean,
    canMoveUp: Boolean,
    canMoveDown: Boolean,
    onPlay: () -> Unit,
    onMove: (RoomQueueMoveDirection) -> Unit,
    onRemove: () -> Unit,
    onCatalogError: () -> Unit,
) {
    val videoId = RoomPlaybackController.extractYouTubeVideoId(item.sourceUrl)
    var failed by remember(videoId) { mutableStateOf(false) }
    WatchSurfaceCard(borderColor = if (isCurrent) WatchTokens.colorSuccess else WatchTokens.colorBorder) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(index.toString(), color = WatchTokens.colorTextSecondary, fontWeight = FontWeight.SemiBold)
                val art = Modifier.size(width = 64.dp, height = 36.dp)
                    .clip(RoundedCornerShape(6.dp)).background(WatchTokens.colorElevated)
                Box(art, contentAlignment = Alignment.Center) {
                    if (videoId != null && !failed) {
                        AsyncImage(
                            model = "${BuildConfig.WEB_ORIGIN}/api/media-catalog/youtube-thumbnail/$videoId",
                            contentDescription = null,
                            modifier = Modifier.matchParentSize(),
                            contentScale = ContentScale.Crop,
                            onError = { failed = true },
                        )
                    } else WatchIcon(WatchIcons.Film01, null, size = 20.dp, tint = WatchTokens.colorTextSecondary)
                }
                Column(Modifier.weight(1f)) {
                    Text(item.title, maxLines = 2, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Medium)
                    Text(
                        queueSourceLabel(item.sourceUrl, roomId, videoId),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchTokens.colorTextSecondary,
                    )
                    if (isCurrent) Text("Current", style = MaterialTheme.typography.labelSmall, color = WatchTokens.colorSuccess)
                }
            }
            if (isOwner) QueueRowActions(item, busy, canMoveUp, canMoveDown, onPlay, onMove, onRemove, onCatalogError)
        }
    }
}

@Composable
private fun QueueRowActions(
    item: QueueItem,
    busy: Boolean,
    canMoveUp: Boolean,
    canMoveDown: Boolean,
    onPlay: () -> Unit,
    onMove: (RoomQueueMoveDirection) -> Unit,
    onRemove: () -> Unit,
    onCatalogError: () -> Unit,
) {
    val context = LocalContext.current
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val showEnds = maxWidth >= 330.dp
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
            if (isTmdbCatalogLink(item.sourceUrl)) {
                IconButton(enabled = !busy, onClick = {
                    try {
                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(item.sourceUrl)))
                    } catch (_: Exception) { onCatalogError() }
                }) { WatchIcon(WatchIcons.ArrowUpRight01, "Open details for ${item.title}", size = 18.dp) }
            } else {
                IconButton(enabled = !busy, onClick = onPlay) { WatchIcon(WatchIcons.Play, "Play ${item.title} in room", size = 18.dp) }
            }
            IconButton(onClick = { onMove(RoomQueueMoveDirection.UP) }, enabled = !busy && canMoveUp) {
                WatchIcon(WatchIcons.ArrowUp01, "Move ${item.title} up", size = 18.dp)
            }
            IconButton(onClick = { onMove(RoomQueueMoveDirection.DOWN) }, enabled = !busy && canMoveDown) {
                WatchIcon(WatchIcons.ArrowDown01, "Move ${item.title} down", size = 18.dp)
            }
            if (showEnds) {
                TextButton(onClick = { onMove(RoomQueueMoveDirection.FIRST) }, enabled = !busy && canMoveUp) { Text("First") }
                TextButton(onClick = { onMove(RoomQueueMoveDirection.LAST) }, enabled = !busy && canMoveDown) { Text("Last") }
            } else {
                Box {
                    var open by remember { mutableStateOf(false) }
                    IconButton(onClick = { open = true }, enabled = !busy) {
                        WatchIcon(WatchIcons.MoreHorizontal, "Move ${item.title} to position", size = 18.dp)
                    }
                    DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
                        DropdownMenuItem(text = { Text("Move to first") }, enabled = !busy && canMoveUp, onClick = {
                            open = false
                            onMove(RoomQueueMoveDirection.FIRST)
                        })
                        DropdownMenuItem(text = { Text("Move to last") }, enabled = !busy && canMoveDown, onClick = {
                            open = false
                            onMove(RoomQueueMoveDirection.LAST)
                        })
                    }
                }
            }
            IconButton(onClick = onRemove, enabled = !busy) {
                WatchIcon(WatchIcons.Delete02, "Remove ${item.title}", size = 18.dp, tint = WatchTokens.colorError)
            }
        }
    }
}
