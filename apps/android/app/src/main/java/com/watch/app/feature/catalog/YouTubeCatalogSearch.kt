package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.YouTubeVideoCandidate
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.rooms.RoomQueueRepository
import com.watch.app.feature.rooms.validYouTubeQuery
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun YouTubeCatalogSearch(
    roomId: String,
    http: WatchHttpClient,
    onBack: () -> Unit,
    onLink: () -> Unit,
    onPick: (String, String) -> Unit,
) {
    val repository = remember(http) { RoomQueueRepository(http) }
    val scope = rememberCoroutineScope()
    var query by remember(roomId) { mutableStateOf("") }
    var busy by remember(roomId) { mutableStateOf(false) }
    var results by remember(roomId) { mutableStateOf<List<YouTubeVideoCandidate>?>(null) }
    var message by remember(roomId) { mutableStateOf<String?>(null) }
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        WatchSecondaryButton("Back to catalog", onBack)
        Text("YouTube", style = MaterialTheme.typography.titleLarge)
        WatchTextField(query, { query = it.take(400); results = null; message = null }, "Video keywords", enabled = !busy)
        WatchPrimaryButton("Search", enabled = !busy && validYouTubeQuery(query), onClick = {
            busy = true; results = null; message = null
            scope.launch {
                try {
                    val response = repository.searchYouTube(roomId, query)
                    if (response.status == "available") results = response.items
                    else message = "YouTube search is unavailable (${response.reason ?: "provider error"})."
                } catch (cancel: CancellationException) { throw cancel }
                catch (e: Exception) { message = e.message ?: "YouTube search failed." }
                finally { busy = false }
            }
        })
        WatchSecondaryButton("Paste a video link", onLink)
        message?.let { WatchBanner(it, isError = true) }
        results?.let { videos ->
            if (videos.isEmpty()) Text("No videos found.")
            videos.forEach { video ->
                CatalogArtworkCard(video.title, video.channelTitle ?: "Review video link",
                    fallbackIcon = com.watch.app.core.design.WatchIcons.PlayCircle,
                    onClick = { onPick(video.watchUrl, video.title) })
            }
        }
    }
}
