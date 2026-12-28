package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.IconButton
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
import com.watch.app.core.network.ApiException
import com.watch.app.feature.rooms.RoomQueueRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun YouTubeCatalogResults(
    videos: List<YouTubeVideoCandidate>,
    thumbnailOrigin: String?,
    roomId: String,
    revision: Int,
    queueSize: Int,
    repository: RoomQueueRepository,
    onQueueUpdated: () -> Unit,
    onPick: (String, String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var busy by remember(roomId) { mutableStateOf(false) }
    var message by remember(roomId) { mutableStateOf<String?>(null) }
    var error by remember(roomId) { mutableStateOf(false) }

    message?.let { WatchBanner(it, isError = error) }
    videos.forEach { video ->
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CatalogArtworkCard(
                video.title, video.channelTitle ?: "YouTube",
                imageUrl = thumbnailOrigin?.let { "$it/api/media-catalog/youtube-thumbnail/${video.videoId}" },
                modifier = Modifier.weight(1f),
                onClick = { onPick(video.watchUrl, video.title) },
            )
            IconButton(enabled = !busy && queueSize < 100, onClick = {
                busy = true
                message = null
                scope.launch {
                    try {
                        repository.importQueue(roomId, revision, listOf(AddQueueItemRequest(video.watchUrl, video.title)))
                        error = false
                        message = "Added to the room queue."
                        onQueueUpdated()
                    } catch (cancel: CancellationException) {
                        throw cancel
                    } catch (e: Exception) {
                        error = true
                        message = if (e !is ApiException || e.status == null || e.status >= 500)
                            "The outcome is uncertain. Check the queue before retrying."
                        else e.message
                    } finally {
                        busy = false
                    }
                }
            }) { WatchIcon(WatchIcons.PlayList, "Add ${video.title} to room queue") }
        }
    }
}
