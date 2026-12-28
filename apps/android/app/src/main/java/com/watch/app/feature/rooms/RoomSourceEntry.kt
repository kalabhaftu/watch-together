package com.watch.app.feature.rooms

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.YouTubeVideoCandidate
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.feature.catalog.loadCuratedYouTube
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private fun isRoomSourceLink(value: String): Boolean {
    val input = value.trim()
    val url = input.toHttpUrlOrNull() ?: return false
    return url.isHttps && url.username.isEmpty() && url.password.isEmpty() &&
        input.toByteArray(Charsets.UTF_8).size <= 2048 && input.none { it.code < 32 || it.code == 127 }
}

@Composable
internal fun RoomSourceEntry(
    roomId: String,
    repository: RoomQueueRepository,
    onPlay: suspend (String, String) -> Unit,
    onQueued: () -> Unit,
    onMatchFile: () -> Unit,
    onChooseFile: () -> Unit,
) {
    val context = LocalContext.current
    val curated = remember(context) { loadCuratedYouTube(context) }
    val scope = rememberCoroutineScope()
    var draft by remember(roomId) { mutableStateOf("") }
    var title by remember(roomId) { mutableStateOf("") }
    var selectedLink by remember(roomId) { mutableStateOf<String?>(null) }
    var results by remember(roomId) { mutableStateOf<List<YouTubeVideoCandidate>?>(null) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var message by remember(roomId) { mutableStateOf<String?>(null) }
    val link = isRoomSourceLink(draft)

    fun changeDraft(next: String) {
        draft = next.take(2048)
        if (selectedLink != null && selectedLink != draft) {
            selectedLink = null
            title = ""
        }
        results = null
        message = null
    }

    fun selectLink(url: String, selectedTitle: String) {
        draft = url
        title = selectedTitle.take(120)
        selectedLink = url
        results = null
        message = null
    }

    fun search() {
        val query = draft.trim()
        if (!validYouTubeQuery(query)) {
            message = "Enter a video link or a search of 2–100 characters."
            return
        }
        if (busy) return
        busy = true
        message = null
        val words = query.split(Regex("\\s+")).filter { it.isNotBlank() }
        results = curated.filter {
            val text = "${it.title} ${it.channelTitle} ${it.topic}"
            words.all { word -> text.contains(word, ignoreCase = true) }
        }.take(15).map { it.candidate() }
        scope.launch {
            try {
                val response = repository.searchYouTube(roomId, query)
                if (response.status == "available") results = response.items
                else message = "YouTube search is unavailable. Showing curated matches."
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (_: Exception) {
                message = "YouTube search is unavailable. Showing curated matches."
            } finally {
                busy = false
            }
        }
    }

    fun submit(queue: Boolean) {
        if (busy || !isRoomSourceLink(draft)) return
        val url = draft.trim()
        val chosenTitle = title.trim()
        busy = true
        message = null
        scope.launch {
            try {
                if (queue) {
                    repository.addQueueItem(roomId, url, chosenTitle.takeIf { it.isNotEmpty() })
                    onQueued()
                } else onPlay(url, chosenTitle)
                draft = ""
                title = ""
                selectedLink = null
                results = null
                if (queue) message = "Added to queue."
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (e: Exception) {
                message = e.message ?: if (queue) "Could not add to the queue." else "Could not play this source."
            } finally {
                busy = false
            }
        }
    }

    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Load or queue media", style = MaterialTheme.typography.titleMedium)
            WatchTextField(draft, ::changeDraft, "Video link or YouTube search", placeholder = "Paste a link or search YouTube", enabled = !busy)
            if (link) {
                WatchTextField(title, { title = it.take(120) }, "Title (optional)", enabled = !busy)
            } else if (draft.isNotBlank()) {
                WatchPrimaryButton("Search", ::search, enabled = !busy, busy = busy, leadingIcon = WatchIcons.Search01)
            }
            RoomExampleSourcePicker(enabled = !busy, onSelect = { selectLink(it.url, it.title) })
            QueueSourceActions(
                canSubmitUrl = link && !busy,
                onPlay = { submit(false) },
                onQueue = { submit(true) },
                onMatchFile = onMatchFile,
                onChooseFile = onChooseFile,
            )
            results?.let { videos ->
                if (videos.isEmpty()) Text("No videos found. Try another search or paste a link.")
                videos.forEach { video ->
                    WatchSurfaceCard(modifier = Modifier.fillMaxWidth().clickable(enabled = !busy) {
                        selectLink(video.watchUrl, video.title)
                    }) {
                        Column {
                            Text(video.title, style = MaterialTheme.typography.bodyMedium)
                            video.channelTitle?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                        }
                    }
                }
            }
            message?.let { WatchBanner(it) }
        }
    }
}
