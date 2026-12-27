package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Checkbox
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.AddQueueItemRequest
import com.watch.app.core.contracts.YouTubeVideoCandidate
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

internal enum class YouTubeImportMode { BOTH, SEARCH, PLAYLIST }

@Composable
internal fun YouTubeQueueImportPanel(
    roomId: String,
    revision: Int,
    queueSize: Int,
    repository: RoomQueueRepository,
    onImported: () -> Unit,
    mode: YouTubeImportMode = YouTubeImportMode.BOTH,
    onPick: ((String, String) -> Unit)? = null,
) {
    val scope = rememberCoroutineScope()
    var query by remember(roomId) { mutableStateOf("") }
    var playlist by remember(roomId) { mutableStateOf("") }
    var loadedPlaylist by remember(roomId) { mutableStateOf<String?>(null) }
    var nextPage by remember(roomId) { mutableStateOf<String?>(null) }
    var results by remember(roomId) { mutableStateOf<List<YouTubeVideoCandidate>?>(null) }
    var selected by remember(roomId) { mutableStateOf<Map<String, YouTubeVideoCandidate>>(emptyMap()) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var message by remember(roomId) { mutableStateOf<String?>(null) }
    val limit = (100 - queueSize).coerceIn(0, 20)

    fun search() {
        if (busy || !validYouTubeQuery(query)) return
        busy = true; message = null; results = null; selected = emptyMap(); nextPage = null; loadedPlaylist = null
        scope.launch {
            try {
                val response = repository.searchYouTube(roomId, query)
                if (response.status == "available") results = response.items
                else message = "YouTube search is unavailable (${response.reason ?: "provider error"})."
            } catch (cancel: CancellationException) { throw cancel }
            catch (e: Exception) { message = e.message ?: "YouTube search failed." }
            finally { busy = false }
        }
    }
    fun browse(id: String, token: String?) {
        if (busy) return
        busy = true; message = null
        if (token == null) { results = null; selected = emptyMap(); nextPage = null; loadedPlaylist = null }
        scope.launch {
            try {
                val response = repository.browseYouTubePlaylist(roomId, id, token)
                if (response.status == "available") {
                    results = response.items; loadedPlaylist = id; nextPage = response.nextPageToken
                } else message = "Playlist unavailable (${response.reason ?: "provider error"})."
            } catch (cancel: CancellationException) { throw cancel }
            catch (e: Exception) { message = e.message ?: "Could not load the playlist." }
            finally { busy = false }
        }
    }
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (mode != YouTubeImportMode.PLAYLIST) {
                Text("YouTube search", style = MaterialTheme.typography.titleMedium)
                WatchTextField(query, { query = it.take(400) }, "Video keywords", enabled = !busy)
                WatchSecondaryButton("Search", { search() }, enabled = !busy && validYouTubeQuery(query))
            }
            if (mode != YouTubeImportMode.SEARCH) {
                Text("YouTube playlist", style = MaterialTheme.typography.titleMedium)
                WatchTextField(playlist, { playlist = it.take(2048) }, "Playlist ID or URL", enabled = !busy)
                WatchSecondaryButton("Browse playlist", {
                    val id = youtubePlaylistId(playlist)
                    if (id == null) message = "Enter a valid YouTube playlist ID or URL." else browse(id, null)
                }, enabled = !busy && playlist.isNotBlank())
            }
            results?.let { videos ->
                if (videos.isEmpty()) Text("No playable videos found.")
                videos.distinctBy { it.videoId }.forEach { video ->
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = video.videoId in selected, enabled = !busy &&
                            (video.videoId in selected || selected.size < limit), onCheckedChange = { checked ->
                            selected = if (checked) selected + (video.videoId to video) else selected - video.videoId
                        })
                        Column(Modifier.weight(1f)) {
                            Text(video.title, style = MaterialTheme.typography.bodyMedium)
                            video.channelTitle?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                        }
                        if (onPick != null) IconButton(onClick = { onPick(video.watchUrl, video.title) }, enabled = !busy) {
                            WatchIcon(WatchIcons.Play, "Play in room", size = 18.dp)
                        }
                    }
                }
            }
            val id = loadedPlaylist
            val token = nextPage
            if (id != null && token != null) WatchSecondaryButton("Next page", { browse(id, token) }, enabled = !busy)
            if (selected.isNotEmpty()) {
                if (selected.size > limit) Text("The queue no longer has room for all selected videos.")
                WatchPrimaryButton("Add ${selected.size} selected to queue", enabled = !busy && selected.size <= limit, onClick = {
                    val items = selected.values.map { AddQueueItemRequest(it.watchUrl, it.title) }
                    busy = true; message = null
                    scope.launch {
                        try {
                            repository.importQueue(roomId, revision, items)
                            selected = emptyMap(); message = "Selected videos were added to the queue."; onImported()
                        } catch (cancel: CancellationException) { throw cancel }
                        catch (e: Exception) {
                            message = if (e !is ApiException || e.status == null || e.status >= 500)
                                "The outcome is uncertain. Check the queue before retrying." else e.message
                        } finally { busy = false }
                    }
                })
                WatchSecondaryButton("Clear selection", { selected = emptyMap() }, enabled = !busy)
            }
            message?.let { WatchBanner(it) }
        }
    }
}
