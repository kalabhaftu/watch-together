package com.watch.app.feature.rooms

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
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
import com.watch.app.core.contracts.AddQueueItemRequest
import com.watch.app.core.contracts.ExternalQueueSource
import com.watch.app.core.contracts.QueueImportRequest
import com.watch.app.core.contracts.QueueItem
import com.watch.app.core.contracts.QueueMoveRequest
import com.watch.app.core.contracts.QueueNextRequest
import com.watch.app.core.contracts.QueueRemoveRequest
import com.watch.app.core.contracts.QueueSuggestion
import com.watch.app.core.contracts.QueueSuggestionsResponse
import com.watch.app.core.contracts.RoomQueueResponse
import com.watch.app.core.contracts.YouTubePlaylistResponse
import com.watch.app.core.contracts.YouTubeSearchResponse
import com.watch.app.core.contracts.YouTubeVideoCandidate
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.launch
import java.net.URLEncoder

class RoomQueueRepository(private val http: WatchHttpClient) {
    suspend fun getQueue(roomId: String): RoomQueueResponse = http.get("/rooms/$roomId/queue")

    suspend fun addQueueItem(roomId: String, sourceUrl: String, title: String) {
        http.postJson<AddQueueItemRequest, Unit>(
            "/rooms/$roomId/queue",
            AddQueueItemRequest(sourceUrl = sourceUrl, title = title),
        )
    }

    suspend fun importQueue(roomId: String, expectedRevision: Int, items: List<AddQueueItemRequest>): RoomQueueResponse =
        http.postJson("/rooms/$roomId/queue/import", QueueImportRequest(expectedRevision, items))

    suspend fun playQueueItem(roomId: String, expectedRevision: Int, itemId: String? = null) {
        http.postJson<QueueNextRequest, Unit>(
            "/rooms/$roomId/queue/next",
            QueueNextRequest(expectedRevision = expectedRevision, itemId = itemId),
        )
    }

    suspend fun removeQueueItem(roomId: String, itemId: String, expectedRevision: Int): RoomQueueResponse =
        http.postJson("/rooms/$roomId/queue/$itemId/remove", QueueRemoveRequest(expectedRevision))

    suspend fun moveQueueItem(roomId: String, itemId: String, direction: String, expectedRevision: Int): RoomQueueResponse =
        http.postJson("/rooms/$roomId/queue/$itemId/move", QueueMoveRequest(expectedRevision, direction))

    suspend fun listSuggestions(roomId: String): List<QueueSuggestion> =
        http.get<QueueSuggestionsResponse>("/rooms/$roomId/queue-suggestions").suggestions

    suspend fun addSuggestion(roomId: String, sourceUrl: String, title: String) {
        http.postJson<ExternalQueueSource, Unit>(
            "/rooms/$roomId/queue-suggestions",
            ExternalQueueSource(sourceUrl = sourceUrl, title = title.takeIf { it.isNotBlank() }),
        )
    }

    suspend fun removeSuggestion(roomId: String, suggestionId: String) =
        http.deleteNoContent("/rooms/$roomId/queue-suggestions/$suggestionId")

    suspend fun approveSuggestion(roomId: String, suggestionId: String) =
        http.postNoContent("/rooms/$roomId/queue-suggestions/$suggestionId/approve")

    suspend fun searchYouTube(roomId: String, query: String): YouTubeSearchResponse {
        val q = URLEncoder.encode(query.trim(), "UTF-8")
        return http.get("/rooms/$roomId/queue/youtube-search?q=$q")
    }

    suspend fun browseYouTubePlaylist(roomId: String, playlistId: String, pageToken: String? = null): YouTubePlaylistResponse {
        val qs = if (pageToken != null) "?pageToken=${URLEncoder.encode(pageToken, "UTF-8")}" else ""
        return http.get("/rooms/$roomId/queue/youtube-playlist/$playlistId$qs")
    }
}

@Composable
fun RoomQueueSection(
    roomId: String,
    isOwner: Boolean,
    currentUserId: String,
    queue: RoomQueueResponse,
    repository: RoomQueueRepository,
    onPlayNowUrl: (url: String, title: String) -> Unit,
    onPickLocalFile: () -> Unit,
    onQueueUpdated: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var urlDraft by remember { mutableStateOf("") }
    var titleDraft by remember { mutableStateOf("") }
    var pasteBatch by remember { mutableStateOf("") }
    var showBulkImport by remember { mutableStateOf(false) }
    var ytQuery by remember { mutableStateOf("") }
    var ytPlaylist by remember { mutableStateOf("") }
    var ytResults by remember { mutableStateOf<List<YouTubeVideoCandidate>>(emptyList()) }
    var suggestions by remember { mutableStateOf<List<QueueSuggestion>>(emptyList()) }
    var suggestUrl by remember { mutableStateOf("") }
    var suggestTitle by remember { mutableStateOf("") }
    var feedback by remember { mutableStateOf<String?>(null) }

    fun refreshSuggestions() {
        scope.launch {
            suggestions = runCatching { repository.listSuggestions(roomId) }.getOrDefault(emptyList())
        }
    }

    LaunchedEffect(roomId) { refreshSuggestions() }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (feedback != null) {
            WatchBanner(message = feedback!!)
        }

        if (isOwner) {
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Load or queue media", style = MaterialTheme.typography.titleMedium)
                    WatchTextField(
                        value = urlDraft,
                        onValueChange = { urlDraft = it },
                        label = "Video or YouTube URL",
                        placeholder = "https://…",
                    )
                    WatchTextField(
                        value = titleDraft,
                        onValueChange = { titleDraft = it },
                        label = "Title (optional)",
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        WatchPrimaryButton(
                            text = "Play now",
                            enabled = urlDraft.isNotBlank(),
                            onClick = {
                                onPlayNowUrl(urlDraft.trim(), titleDraft.trim())
                                urlDraft = ""
                                titleDraft = ""
                            },
                            modifier = Modifier.weight(1f),
                        )
                        WatchSecondaryButton(
                            text = "Add to queue",
                            enabled = urlDraft.isNotBlank(),
                            onClick = {
                                scope.launch {
                                    runCatching {
                                        repository.addQueueItem(
                                            roomId,
                                            urlDraft.trim(),
                                            titleDraft.trim().ifEmpty { urlDraft.trim() },
                                        )
                                    }.onSuccess {
                                        urlDraft = ""
                                        titleDraft = ""
                                        onQueueUpdated()
                                        feedback = "Added to queue."
                                    }.onFailure { feedback = it.message ?: "Failed to queue." }
                                }
                            },
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        WatchSecondaryButton(
                            text = "Match local file",
                            onClick = onPickLocalFile,
                            modifier = Modifier.weight(1f),
                        )
                        WatchSecondaryButton(
                            text = if (showBulkImport) "Hide import" else "Bulk import",
                            onClick = { showBulkImport = !showBulkImport },
                            modifier = Modifier.weight(1f),
                        )
                    }
                    if (showBulkImport) {
                        WatchTextField(
                            value = pasteBatch,
                            onValueChange = { pasteBatch = it },
                            label = "Paste up to 20 links (one per line)",
                            singleLine = false,
                            maxLines = 5,
                        )
                        WatchPrimaryButton(
                            text = "Import links",
                            onClick = {
                                val parsed = pasteBatch.lines()
                                    .map { it.trim() }
                                    .filter { it.startsWith("https://") || it.startsWith("http://") }
                                    .take(20)
                                    .map { AddQueueItemRequest(sourceUrl = it, title = it) }
                                if (parsed.isNotEmpty()) {
                                    scope.launch {
                                        runCatching { repository.importQueue(roomId, queue.revision, parsed) }
                                            .onSuccess {
                                                pasteBatch = ""
                                                showBulkImport = false
                                                onQueueUpdated()
                                                feedback = "Imported ${parsed.size} items."
                                            }
                                            .onFailure { feedback = it.message ?: "Import failed." }
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }

            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("YouTube search & playlist", style = MaterialTheme.typography.titleMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        WatchTextField(
                            value = ytQuery,
                            onValueChange = { ytQuery = it },
                            label = "Search YouTube",
                            modifier = Modifier.weight(1f),
                        )
                        WatchSecondaryButton(
                            text = "Search",
                            onClick = {
                                scope.launch {
                                    runCatching { repository.searchYouTube(roomId, ytQuery) }
                                        .onSuccess { res ->
                                            if (res.status == "available") ytResults = res.items
                                            else feedback = "YouTube search unavailable (${res.reason ?: "disabled"})."
                                        }
                                        .onFailure { feedback = it.message ?: "Search failed." }
                                }
                            },
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        WatchTextField(
                            value = ytPlaylist,
                            onValueChange = { ytPlaylist = it },
                            label = "Playlist ID or URL",
                            modifier = Modifier.weight(1f),
                        )
                        WatchSecondaryButton(
                            text = "Load",
                            onClick = {
                                val id = extractPlaylistId(ytPlaylist)
                                if (id == null) {
                                    feedback = "Enter a valid YouTube playlist ID or URL."
                                } else {
                                    scope.launch {
                                        runCatching { repository.browseYouTubePlaylist(roomId, id) }
                                            .onSuccess { res ->
                                                if (res.status == "available") ytResults = res.items
                                                else feedback = "Playlist unavailable (${res.reason ?: "error"})."
                                            }
                                            .onFailure { feedback = it.message ?: "Load failed." }
                                    }
                                }
                            },
                        )
                    }
                    ytResults.forEach { video ->
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(video.title, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                            WatchSecondaryButton(text = "Queue", onClick = {
                                scope.launch {
                                    runCatching { repository.addQueueItem(roomId, video.watchUrl, video.title) }
                                        .onSuccess { onQueueUpdated(); feedback = "Queued ${video.title}" }
                                        .onFailure { feedback = it.message ?: "Queue failed." }
                                }
                            })
                        }
                    }
                }
            }
        } else {
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Suggest a video", style = MaterialTheme.typography.titleMedium)
                    WatchTextField(value = suggestUrl, onValueChange = { suggestUrl = it }, label = "HTTPS video URL")
                    WatchTextField(value = suggestTitle, onValueChange = { suggestTitle = it }, label = "Title (optional)")
                    WatchPrimaryButton(
                        text = "Send suggestion",
                        enabled = suggestUrl.isNotBlank(),
                        onClick = {
                            scope.launch {
                                runCatching { repository.addSuggestion(roomId, suggestUrl.trim(), suggestTitle.trim()) }
                                    .onSuccess {
                                        suggestUrl = ""
                                        suggestTitle = ""
                                        refreshSuggestions()
                                        feedback = "Suggestion sent to the room owner."
                                    }
                                    .onFailure { feedback = it.message ?: "Suggestion failed." }
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }

        if (suggestions.isNotEmpty()) {
            Text("Queue suggestions (${suggestions.size})", style = MaterialTheme.typography.titleMedium)
            suggestions.forEach { s ->
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(s.title, fontWeight = FontWeight.Medium)
                        Text(s.sourceUrl, style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (isOwner) {
                                WatchPrimaryButton(text = "Approve", onClick = {
                                    scope.launch {
                                        runCatching { repository.approveSuggestion(roomId, s.id) }
                                            .onSuccess { refreshSuggestions(); onQueueUpdated() }
                                            .onFailure { feedback = it.message }
                                    }
                                })
                            }
                            if (isOwner || s.suggestedByUserId.equals(currentUserId, ignoreCase = true)) {
                                WatchSecondaryButton(text = "Remove", onClick = {
                                    scope.launch {
                                        runCatching { repository.removeSuggestion(roomId, s.id) }
                                            .onSuccess { refreshSuggestions() }
                                    }
                                })
                            }
                        }
                    }
                }
            }
        }

        Text("Up next (${queue.items.size})", style = MaterialTheme.typography.titleMedium)
        if (queue.items.isEmpty()) {
            Text("The queue is empty.", color = WatchColors.textMuted)
        } else {
            queue.items.forEachIndexed { index, item ->
                QueueRowCard(
                    index = index + 1,
                    item = item,
                    isCurrent = item.id == queue.currentQueueItemId,
                    isOwner = isOwner,
                    canMoveUp = index > 0,
                    canMoveDown = index < queue.items.lastIndex,
                    onPlay = {
                        scope.launch {
                            runCatching { repository.playQueueItem(roomId, queue.revision, item.id) }
                                .onSuccess { onQueueUpdated() }
                                .onFailure { feedback = it.message }
                        }
                    },
                    onMove = { dir ->
                        scope.launch {
                            runCatching { repository.moveQueueItem(roomId, item.id, dir, queue.revision) }
                                .onSuccess { onQueueUpdated() }
                                .onFailure { feedback = it.message }
                        }
                    },
                    onRemove = {
                        scope.launch {
                            runCatching { repository.removeQueueItem(roomId, item.id, queue.revision) }
                                .onSuccess { onQueueUpdated() }
                                .onFailure { feedback = it.message }
                        }
                    },
                )
            }
        }
    }
}

@Composable
private fun QueueRowCard(
    index: Int,
    item: QueueItem,
    isCurrent: Boolean,
    isOwner: Boolean,
    canMoveUp: Boolean,
    canMoveDown: Boolean,
    onPlay: () -> Unit,
    onMove: (String) -> Unit,
    onRemove: () -> Unit,
) {
    WatchSurfaceCard(
        borderColor = if (isCurrent) WatchTokens.colorSuccess else WatchTokens.colorBorder,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text("$index.", color = WatchColors.textMuted, fontWeight = FontWeight.SemiBold)
            Column(modifier = Modifier.weight(1f)) {
                Text(item.title, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Medium)
                Text(
                    if (item.sourceUrl.startsWith("watch-local-file://")) "Local matched file" else item.sourceUrl,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textMuted,
                )
            }
            if (isOwner) {
                IconButton(onClick = onPlay) { WatchIcon(WatchIcons.Play, "Play item", size = 18.dp) }
                if (canMoveUp) IconButton(onClick = { onMove("up") }) { WatchIcon(WatchIcons.ArrowUp01, "Move up", size = 18.dp) }
                if (canMoveDown) IconButton(onClick = { onMove("down") }) { WatchIcon(WatchIcons.ArrowDown01, "Move down", size = 18.dp) }
                IconButton(onClick = onRemove) { WatchIcon(WatchIcons.Delete02, "Remove", size = 18.dp, tint = WatchTokens.colorError) }
            }
        }
    }
}

private fun extractPlaylistId(raw: String): String? {
    val trimmed = raw.trim()
    if (Regex("^[A-Za-z0-9_-]{10,128}$").matches(trimmed)) return trimmed
    val match = Regex("[?&]list=([A-Za-z0-9_-]{10,128})").find(trimmed)
    return match?.groupValues?.getOrNull(1)
}
