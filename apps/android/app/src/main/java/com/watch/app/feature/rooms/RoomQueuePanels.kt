package com.watch.app.feature.rooms

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.AddQueueItemRequest
import com.watch.app.core.contracts.QueueImportRequest
import com.watch.app.core.contracts.QueueMoveRequest
import com.watch.app.core.contracts.QueueNextRequest
import com.watch.app.core.contracts.QueueRemoveRequest
import com.watch.app.core.contracts.PlaybackResponse
import com.watch.app.core.contracts.RoomQueueResponse
import com.watch.app.core.contracts.YouTubePlaylistResponse
import com.watch.app.core.contracts.YouTubeSearchResponse
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.player.sendPlaybackCommand
import kotlinx.coroutines.launch
import java.net.URLEncoder

private enum class QueueImportTab(val label: String) {
    LINKS("Links"), SEARCH("Search YouTube"), PLAYLIST("YouTube playlist"),
}

class RoomQueueRepository(private val http: WatchHttpClient) {
    suspend fun getQueue(roomId: String): RoomQueueResponse = http.get("/rooms/$roomId/queue")

    suspend fun addQueueItem(roomId: String, sourceUrl: String, title: String?, localFileName: String? = null) {
        http.postJson<AddQueueItemRequest, Unit>(
            "/rooms/$roomId/queue",
            AddQueueItemRequest(sourceUrl = sourceUrl, title = title, localFileName = localFileName),
        )
    }

    suspend fun importQueue(roomId: String, expectedRevision: Int, items: List<AddQueueItemRequest>): RoomQueueResponse =
        http.postJson("/rooms/$roomId/queue/import", QueueImportRequest(expectedRevision, items))

    suspend fun playQueueItem(roomId: String, expectedRevision: Int, itemId: String? = null): PlaybackResponse =
        http.sendPlaybackCommand(
            "/rooms/$roomId/queue/next",
            QueueNextRequest(expectedRevision = expectedRevision, itemId = itemId),
        )

    suspend fun removeQueueItem(roomId: String, itemId: String, expectedRevision: Int): RoomQueueResponse =
        http.postJson("/rooms/$roomId/queue/$itemId/remove", QueueRemoveRequest(expectedRevision))

    suspend fun moveQueueItem(roomId: String, itemId: String, direction: String, expectedRevision: Int): RoomQueueResponse =
        http.postJson("/rooms/$roomId/queue/$itemId/move", QueueMoveRequest(expectedRevision, direction))

    suspend fun searchYouTube(roomId: String, query: String): YouTubeSearchResponse {
        require(validYouTubeQuery(query)) { "Enter 2 to 100 characters to search YouTube." }
        val q = URLEncoder.encode(query.trim(), "UTF-8")
        return http.get<YouTubeSearchResponse>("/rooms/$roomId/queue/youtube-search?q=$q").also {
            require(it.status in setOf("available", "unavailable"))
            validateYouTubeVideos(it.items, 15, unique = true)
        }
    }

    suspend fun youtubeFeed(roomId: String): YouTubeSearchResponse =
        http.get<YouTubeSearchResponse>("/rooms/$roomId/queue/youtube-feed").also {
            require(it.status in setOf("available", "unavailable"))
            validateYouTubeVideos(it.items, 15, unique = true)
        }

    suspend fun browseYouTubePlaylist(roomId: String, playlistId: String, pageToken: String? = null): YouTubePlaylistResponse {
        require(youtubePlaylistId(playlistId) == playlistId && (pageToken == null || validPlaylistToken(pageToken)))
        val qs = if (pageToken != null) "?pageToken=${URLEncoder.encode(pageToken, "UTF-8")}" else ""
        return http.get<YouTubePlaylistResponse>("/rooms/$roomId/queue/youtube-playlist/$playlistId$qs").also {
            require(it.status in setOf("available", "unavailable"))
            if (it.status == "available") require(it.playlistId == playlistId &&
                (it.nextPageToken == null || validPlaylistToken(it.nextPageToken)))
            validateYouTubeVideos(it.items, 20, unique = false)
        }
    }
}

@Composable
fun RoomQueueSection(
    roomId: String,
    isOwner: Boolean,
    currentUserId: String,
    queue: RoomQueueResponse,
    playbackRevision: Int,
    repository: RoomQueueRepository,
    suggestionsRepository: QueueSuggestionsRepository,
    onPlayNowUrl: (url: String, title: String) -> Unit,
    onQueueSelected: suspend (PlaybackResponse) -> Unit,
    onPickLocalFile: () -> Unit,
    onChooseNewLocalFile: () -> Unit,
    onQueueUpdated: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var urlDraft by remember { mutableStateOf("") }
    var titleDraft by remember { mutableStateOf("") }
    var importTab by remember(roomId) { mutableStateOf(QueueImportTab.LINKS) }
    var suggestions by remember(roomId) { mutableStateOf<List<RoomQueueSuggestion>>(emptyList()) }
    var suggestUrl by remember { mutableStateOf("") }
    var suggestTitle by remember { mutableStateOf("") }
    var suggestionBusy by remember(roomId) { mutableStateOf(false) }
    var feedback by remember { mutableStateOf<String?>(null) }


    suspend fun refreshSuggestions() {
        try {
            suggestions = suggestionsRepository.list(roomId)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            if (e is com.watch.app.core.network.ApiException && e.status in setOf(401, 403, 404)) suggestions = emptyList()
            feedback = e.message ?: "Could not load suggestions."
        }
    }

    fun updateSuggestions(action: suspend () -> Unit) {
        if (suggestionBusy) return
        suggestionBusy = true
        scope.launch {
            try {
                action()
                refreshSuggestions()
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                feedback = e.message ?: "Could not update suggestions."
            } finally {
                suggestionBusy = false
            }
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
                        placeholder = "https://...",
                    )
                    WatchTextField(
                        value = titleDraft,
                        onValueChange = { titleDraft = it },
                        label = "Title (optional)",
                    )
                    RoomExampleSourcePicker { source ->
                        urlDraft = source.url
                        titleDraft = source.title
                    }
                    QueueSourceActions(
                        canSubmitUrl = urlDraft.isNotBlank(),
                        onPlay = {
                            onPlayNowUrl(urlDraft.trim(), titleDraft.trim())
                            urlDraft = ""
                            titleDraft = ""
                        },
                        onQueue = {
                            val sourceUrl = urlDraft.trim()
                            val sourceTitle = titleDraft.trim().takeIf { it.isNotEmpty() }
                            scope.launch {
                                try {
                                    repository.addQueueItem(roomId, sourceUrl, sourceTitle)
                                    urlDraft = ""
                                    titleDraft = ""
                                    onQueueUpdated()
                                    feedback = "Added to queue."
                                } catch (e: kotlinx.coroutines.CancellationException) {
                                    throw e
                                } catch (e: Exception) {
                                    feedback = e.message ?: "Failed to queue."
                                }
                            }
                        },
                        onMatchFile = onPickLocalFile,
                        onChooseFile = onChooseNewLocalFile,
                    )
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    QueueImportTab.entries.forEach { tab ->
                        FilterChip(importTab == tab, { importTab = tab }, label = { Text(tab.label) })
                    }
                }
                key(importTab) {
                    when (importTab) {
                        QueueImportTab.LINKS -> QueueUrlImportPanel(roomId, queue.revision, repository, onQueueUpdated)
                        QueueImportTab.SEARCH, QueueImportTab.PLAYLIST -> YouTubeQueueImportPanel(
                            roomId, queue.revision, queue.items.size, repository, onQueueUpdated,
                            mode = if (importTab == QueueImportTab.SEARCH) YouTubeImportMode.SEARCH else YouTubeImportMode.PLAYLIST,
                        )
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
                        enabled = suggestUrl.isNotBlank() && !suggestionBusy,
                        onClick = {
                            updateSuggestions {
                                suggestionsRepository.create(roomId, suggestUrl.trim(), suggestTitle.trim().takeIf { it.isNotEmpty() })
                                suggestUrl = ""
                                suggestTitle = ""
                                feedback = "Suggestion sent to the room owner."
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
                QueueSuggestionCard(
                    suggestion = s,
                    author = null,
                    busy = suggestionBusy,
                    onApprove = if (isOwner) ({ updateSuggestions { suggestionsRepository.approve(roomId, s.id); onQueueUpdated() } }) else null,
                    onRemove = if (isOwner || s.addedByUserId.equals(currentUserId, ignoreCase = true))
                        ({ updateSuggestions { suggestionsRepository.remove(roomId, s.id) } }) else null,
                )
            }
        }

        Text("Up next (${queue.items.size})", style = MaterialTheme.typography.titleMedium)
        if (isOwner && queue.items.isNotEmpty()) {
            WatchSecondaryButton("Play next", onClick = {
                scope.launch {
                    try {
                        val response = repository.playQueueItem(roomId, playbackRevision)
                        onQueueSelected(response)
                        onQueueUpdated()
                    } catch (cancel: kotlinx.coroutines.CancellationException) {
                        throw cancel
                    } catch (e: Exception) {
                        feedback = e.message ?: "Could not play the next item."
                    }
                }
            }, leadingIcon = WatchIcons.Play)
        }
        if (queue.items.isEmpty()) {
            Text("The queue is empty.", color = WatchColors.textMuted)
        } else {
            queue.items.forEachIndexed { index, item ->
                QueueRowCard(
                    index = index + 1,
                    roomId = roomId,
                    item = item,
                    isCurrent = item.id == queue.currentQueueItemId,
                    isOwner = isOwner,
                    canMoveUp = index > 0,
                    canMoveDown = index < queue.items.lastIndex,
                    onPlay = {
                        scope.launch {
                            runCatching {
                                val response = repository.playQueueItem(roomId, playbackRevision, item.id)
                                onQueueSelected(response)
                                onQueueUpdated()
                            }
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
