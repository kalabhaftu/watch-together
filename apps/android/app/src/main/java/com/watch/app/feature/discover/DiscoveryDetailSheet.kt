package com.watch.app.feature.discover

import com.watch.app.core.design.WatchColors

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.watch.app.core.contracts.DiscoveryDetail
import com.watch.app.core.contracts.DiscoveryItem
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTokens
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DiscoveryDetailSheet(
    item: DiscoveryItem,
    detail: DiscoveryDetail?,
    loading: Boolean,
    repository: DiscoverRepository,
    onDismiss: () -> Unit,
    onCreateRoom: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var rooms by remember(item.id, item.mediaType) { mutableStateOf<List<RoomSummary>?>(null) }
    var busy by remember(item.id, item.mediaType) { mutableStateOf(false) }
    var notice by remember(item.id, item.mediaType) { mutableStateOf<String?>(null) }
    var isError by remember(item.id, item.mediaType) { mutableStateOf(false) }
    val catalogUrl = "https://www.themoviedb.org/${item.mediaType}/${item.id}"
    val title = catalogTitle(item.title)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = WatchTokens.colorSurface,
        contentColor = WatchTokens.colorTextPrimary,
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp),
            contentPadding = PaddingValues(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Text(item.title, style = MaterialTheme.typography.headlineMedium)
                if (loading) CircularProgressIndicator()
                else if (detail == null) Text("Title details are unavailable.")
            }
            if (detail != null) {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            listOfNotNull(
                                if (detail.mediaType == "movie") "Movie" else "TV series",
                                detail.releaseDate?.take(4),
                                detail.runtimeMinutes?.let { "$it min" },
                                detail.seasons?.let { "$it seasons" },
                                detail.rating?.let { String.format("%.1f ★", it) },
                            ).joinToString(" · "),
                            color = WatchColors.textSecondary,
                        )
                        if (detail.overview.isNotBlank()) Text(detail.overview)
                        if (detail.cast.isNotEmpty()) {
                            Text("Cast", style = MaterialTheme.typography.titleMedium)
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                items(detail.cast, key = { it.id }) { member ->
                                    Column {
                                        member.profileUrl?.let { AsyncImage(it, null, Modifier.size(64.dp), contentScale = ContentScale.Crop) }
                                        Text(member.name)
                                        member.character?.let { Text(it, color = WatchColors.textSecondary) }
                                    }
                                }
                            }
                        }
                        detail.trailer?.let { trailer ->
                            WatchSecondaryButton(text = "Watch trailer on YouTube", leadingIcon = WatchIcons.PlayCircle, onClick = {
                                runCatching {
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/watch?v=${Uri.encode(trailer.key)}")))
                                }.onFailure { isError = true; notice = "No app can open this trailer." }
                            })
                        }
                    }
                }
            }
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    notice?.let { WatchBanner(message = it, isError = isError) }
                    WatchPrimaryButton(text = "Create room from title", leadingIcon = WatchIcons.PlusSign, onClick = {
                        onDismiss()
                        onCreateRoom(catalogTitle(item.title, 80, "Watch party"))
                    }, modifier = Modifier.fillMaxWidth())
                    WatchSecondaryButton(text = "Save to personal watchlist", leadingIcon = WatchIcons.Bookmark01, enabled = !busy, onClick = {
                        scope.launch {
                            busy = true
                            runCatching { repository.saveToPersonalWatchlist(title, catalogUrl) }
                                .onSuccess { isError = false; notice = "Saved the TMDB link to your watchlist." }
                                .onFailure { isError = true; notice = it.message ?: "Could not save the title." }
                            busy = false
                        }
                    }, modifier = Modifier.fillMaxWidth())
                    WatchSecondaryButton(text = "Save to a room watchlist", leadingIcon = WatchIcons.MeetingRoom, enabled = !busy, onClick = {
                        scope.launch {
                            busy = true
                            runCatching { repository.listMyRooms() }
                                .onSuccess { rooms = it; isError = false; notice = if (it.isEmpty()) "You do not belong to a room yet." else null }
                                .onFailure { isError = true; notice = it.message ?: "Could not load rooms." }
                            busy = false
                        }
                    }, modifier = Modifier.fillMaxWidth())
                    rooms?.forEach { room ->
                        TextButton(enabled = !busy, onClick = {
                            scope.launch {
                                busy = true
                                runCatching { repository.saveToRoomWatchlist(room.id, title, catalogUrl) }
                                    .onSuccess { rooms = null; isError = false; notice = "Saved to ${room.name} watchlist." }
                                    .onFailure { isError = true; notice = it.message ?: "Could not save the title." }
                                busy = false
                            }
                        }) { Text("Save to ${room.name}") }
                    }
                }
            }
        }
    }
}

private fun catalogTitle(value: String, limit: Int = 120, fallback: String = "TMDB catalog item"): String {
    val normalized = value.replace(Regex("[\\u0000-\\u001f\\u007f-\\u009f]"), " ").replace(Regex("\\s+"), " ").trim()
    val count = normalized.codePointCount(0, normalized.length).coerceAtMost(limit)
    return normalized.substring(0, normalized.offsetByCodePoints(0, count)).trim().ifEmpty { fallback }
}
