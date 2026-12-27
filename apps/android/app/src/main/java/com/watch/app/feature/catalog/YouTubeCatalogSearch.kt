package com.watch.app.feature.catalog

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.YouTubeVideoCandidate
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.player.RoomPlaybackController
import com.watch.app.feature.rooms.RoomQueueRepository
import com.watch.app.feature.rooms.QueueUrlImportPanel
import com.watch.app.feature.rooms.YouTubeImportMode
import com.watch.app.feature.rooms.YouTubeQueueImportPanel
import com.watch.app.feature.rooms.validYouTubeQuery
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

@Composable
internal fun YouTubeCatalogSearch(
    roomId: String,
    http: WatchHttpClient,
    queueRevision: Int,
    queueSize: Int,
    onQueueUpdated: () -> Unit,
    initialQuery: String = "",
    onBack: () -> Unit,
    onLink: () -> Unit,
    onPick: (String, String) -> Unit,
) {
    val context = LocalContext.current
    val curated = remember(context) { loadCuratedYouTube(context) }
    var curatedOrder by remember(curated) { mutableStateOf(curated.shuffled()) }
    val repository = remember(http) { RoomQueueRepository(http) }
    val scope = rememberCoroutineScope()
    var thumbnailOrigin by remember(http) { mutableStateOf<String?>(null) }
    var query by remember(roomId, initialQuery) { mutableStateOf(initialQuery) }
    var topic by remember(roomId) { mutableStateOf("All") }
    var view by remember(roomId) { mutableStateOf("Discover") }
    var busy by remember(roomId) { mutableStateOf(false) }
    var results by remember(roomId) { mutableStateOf<List<YouTubeVideoCandidate>>(emptyList()) }
    var feed by remember(roomId) { mutableStateOf<List<YouTubeVideoCandidate>>(emptyList()) }
    var message by remember(roomId) { mutableStateOf<String?>(null) }
    var request by remember(roomId) { mutableStateOf<Job?>(null) }

    fun switchView(next: String) {
        request?.cancel()
        view = next
        busy = false
        message = null
        query = ""
    }
    fun search() {
        val input = query.trim()
        val id = if (input.startsWith("https://")) RoomPlaybackController.extractYouTubeVideoId(input) else null
        if (id != null) {
            onPick("https://www.youtube.com/watch?v=$id", "YouTube video")
            return
        }
        if (input.startsWith("http://", true) || input.startsWith("https://", true)) {
            message = "Enter a valid HTTPS YouTube video link."
            return
        }
        if (!validYouTubeQuery(input)) {
            message = "Enter 2 to 100 characters or paste a valid YouTube link."
            return
        }
        request?.cancel()
        view = "Results"
        val words = input.split(Regex("\\s+")).filter { it.isNotBlank() }
        results = curated.filter {
            val text = "${it.title} ${it.channelTitle} ${it.topic}"
            words.all { word -> text.contains(word, ignoreCase = true) }
        }.take(15).map { it.candidate() }
        busy = true
        message = null
        request = scope.launch {
            try {
                val response = repository.searchYouTube(roomId, input)
                if (response.status == "available") results = response.items
                else message = "Global search is unavailable. Showing curated matches."
            } catch (e: CancellationException) { throw e }
            catch (_: Exception) { message = "Global search is unavailable. Showing curated matches." }
            finally { busy = false }
        }
    }
    LaunchedEffect(http) { thumbnailOrigin = http.serverConfig.browserOrigin().trimEnd('/') }
    LaunchedEffect(roomId, repository) {
        try {
            val response = repository.youtubeFeed(roomId)
            if (response.status == "available") feed = response.items.shuffled()
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (_: Exception) {
            // Curated videos remain available without the provider.
        }
    }
    LaunchedEffect(roomId, initialQuery) {
        if (initialQuery.isNotBlank()) search()
    }
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        WatchSecondaryButton("Back to catalog", onBack)
        Text("YouTube", style = MaterialTheme.typography.titleLarge)
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(view == "Discover", { if (view != "Discover") switchView("Discover") }, label = { Text("Discover") })
            FilterChip(view in setOf("Search", "Results"), { switchView("Search") }, label = { Text("Search") })
            FilterChip(view == "Playlist", { switchView("Playlist") }, label = { Text("Playlist") })
            FilterChip(view == "Links", { switchView("Links") }, label = { Text("Import links") })
        }
        when (view) {
            "Search", "Playlist" -> {
                key(view) {
                    YouTubeQueueImportPanel(roomId, queueRevision, queueSize, repository, onQueueUpdated,
                        mode = if (view == "Search") YouTubeImportMode.SEARCH else YouTubeImportMode.PLAYLIST,
                        onPick = onPick)
                }
            }
            "Links" -> QueueUrlImportPanel(roomId, queueRevision, repository, onQueueUpdated)
            else -> {
                WatchTextField(query, { query = it.take(400) }, "Search YouTube or paste a link")
                WatchPrimaryButton("Search", onClick = ::search, enabled = !busy && query.isNotBlank())
                WatchSecondaryButton("Add another video link", onLink)
                message?.let { WatchBanner(it, isError = true) }
                if (view == "Discover") {
                    Text(if (feed.isNotEmpty()) "Popular on YouTube" else "Explore curated videos",
                        style = MaterialTheme.typography.titleMedium)
                    WatchSecondaryButton("Shuffle", {
                        if (feed.isNotEmpty()) feed = feed.shuffled() else curatedOrder = curatedOrder.shuffled()
                    }, leadingIcon = WatchIcons.Refresh01)
                    if (feed.isEmpty()) {
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            (listOf("All") + curated.map { it.topic }.distinct()).forEach { option ->
                                FilterChip(topic == option, { topic = option }, label = { Text(option) })
                            }
                        }
                    }
                }
                if (busy) Text("Loading videos...")
                val shown = if (view == "Discover") {
                    if (feed.isNotEmpty()) feed else curatedOrder.filter { topic == "All" || it.topic == topic }.map { it.candidate() }
                } else results
                if (!busy && shown.isEmpty()) Text("No videos found.")
                shown.forEach { video ->
                    CatalogArtworkCard(video.title, video.channelTitle ?: "YouTube",
                        imageUrl = thumbnailOrigin?.let { "$it/api/media-catalog/youtube-thumbnail/${video.videoId}" },
                        onClick = { onPick(video.watchUrl, video.title) })
                }
            }
        }
    }
}
