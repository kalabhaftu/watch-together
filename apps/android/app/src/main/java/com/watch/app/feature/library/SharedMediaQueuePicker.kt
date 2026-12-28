package com.watch.app.feature.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.MediaAsset
import com.watch.app.core.design.WatchAdaptiveAction
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Room owners can queue or immediately play their own ready library uploads. */
@Composable
internal fun SharedMediaQueuePicker(
    roomId: String,
    repository: MediaLibraryRepository,
    busy: Boolean,
    onQueued: () -> Unit,
    onPlayQueued: suspend (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var revision by remember(roomId) { mutableIntStateOf(0) }
    var assets by remember(roomId) { mutableStateOf<List<MediaAsset>?>(null) }
    var loading by remember(roomId) { mutableStateOf(true) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    var adding by remember(roomId) { mutableStateOf<String?>(null) }
    var query by remember(roomId) { mutableStateOf("") }

    LaunchedEffect(roomId, revision, repository) {
        loading = true
        error = null
        try {
            assets = repository.listAssets()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.message ?: "Could not load the media library."
        } finally {
            loading = false
        }
    }
    val all = assets.orEmpty()
    val availability = rememberRoomShareAvailability(all, repository, revision)
    val playable = all.filter { hasNativeRoomPlayback(it) || availability[it.id] == RoomShareAvailability.READY }
    val filtered = playable.filter { it.fileName.contains(query.trim(), ignoreCase = true) }
    val preparing = availability.values.any { it == RoomShareAvailability.CHECKING || it == RoomShareAvailability.PROCESSING }

    fun add(asset: MediaAsset, play: Boolean) {
        if (busy || adding != null) return
        adding = asset.id
        error = null
        scope.launch {
            try {
                val result = repository.shareAssetToRoom(roomId, asset.id)
                require(result.item.roomId.equals(roomId, ignoreCase = true)) { "Unexpected room queue response. Refresh before retrying." }
                onQueued()
                if (play) onPlayQueued(result.item.id)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.message ?: "Could not add this video to the room."
            } finally {
                adding = null
            }
        }
    }

    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Media library", style = MaterialTheme.typography.titleMedium)
            Text("Play an upload now or add it to the queue.", color = WatchColors.textSecondary)
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val labels = maxWidth >= 420.dp
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    WatchAdaptiveAction("Refresh uploads", WatchIcons.Refresh01, labels, enabled = !busy && adding == null && !loading) {
                        revision++
                    }
                }
            }
            if (loading) CircularProgressIndicator()
            error?.let { WatchBanner(it, isError = true) }
            if (preparing) Text("Checking or preparing processed uploads…", color = WatchColors.textSecondary)
            if (!loading && playable.isEmpty() && !preparing && error == null) {
                Text("No playable uploads yet.", color = WatchColors.textSecondary)
            }
            if (playable.isNotEmpty()) {
                WatchTextField(query, { query = it.take(120) }, "Search uploads")
                if (filtered.isEmpty()) Text("No matching uploads.", color = WatchColors.textSecondary)
                filtered.forEach { asset ->
                    WatchSurfaceCard {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(asset.fileName, style = MaterialTheme.typography.bodyMedium)
                            BoxWithConstraints(Modifier.fillMaxWidth()) {
                                val labels = maxWidth >= 420.dp
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    WatchAdaptiveAction("Add to queue", WatchIcons.PlayList, labels, enabled = !busy && adding == null) {
                                        add(asset, false)
                                    }
                                    WatchAdaptiveAction("Play now", WatchIcons.Play, labels, enabled = !busy && adding == null, primary = true) {
                                        add(asset, true)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
