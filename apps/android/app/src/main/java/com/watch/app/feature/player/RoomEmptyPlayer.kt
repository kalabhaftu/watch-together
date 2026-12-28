package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.feature.rooms.RoomExampleSourcePicker
import kotlinx.coroutines.launch
import java.net.URI

@Composable
internal fun RoomEmptyPlayer(
    isOwner: Boolean,
    locallyUnloaded: Boolean,
    onResume: () -> Unit,
    onChooseFile: () -> Unit,
    onAddMedia: (() -> Unit)?,
    onInvite: (() -> Unit)?,
    onLoadUrl: suspend (String, String) -> Unit,
    onSearchYouTube: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var url by remember { mutableStateOf("") }
    var selectedTitle by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxWidth().padding(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        WatchIcon(WatchIcons.Film01, null, size = 22.dp, tint = WatchColors.textSecondary)
        Text(if (locallyUnloaded) "Video unloaded" else "Nothing playing yet",
            style = MaterialTheme.typography.titleMedium)
        Text(
            when {
                locallyUnloaded -> "The room's video is unloaded on this device."
                isOwner -> "Search YouTube or paste a link to start watching together."
                else -> "The room owner can choose what to watch."
            },
            style = MaterialTheme.typography.bodySmall,
            color = WatchColors.textSecondary,
        )
        if (locallyUnloaded) WatchSecondaryButton("Resume room video", onResume)
        if (isOwner) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RoomVideoLinkField(url, { url = it; selectedTitle = null; error = null },
                    modifier = Modifier.weight(1f), enabled = !busy)
                val isLink = Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://|^magnet:", RegexOption.IGNORE_CASE).containsMatchIn(url.trim())
                WatchPrimaryButton(if (isLink) "Play" else "Search", leadingIcon = if (isLink) WatchIcons.Play else WatchIcons.Search01, enabled = !busy && url.isNotBlank(), busy = busy, onClick = {
                    val link = url.trim()
                    if (!isLink) {
                        if (com.watch.app.feature.rooms.validYouTubeQuery(link)) {
                            onSearchYouTube(link)
                            url = ""
                            error = null
                        } else error = "Enter a video link or a search of 2-100 characters."
                        return@WatchPrimaryButton
                    }
                    val valid = com.watch.app.core.contracts.readMagnetSource(link) != null ||
                        runCatching { URI(link).let { it.scheme.equals("https", true) && !it.host.isNullOrBlank() } }.getOrDefault(false)
                    if (!valid) {
                        error = "Check the HTTPS video link or magnet link and try again."
                    } else {
                        busy = true
                        scope.launch {
                            try {
                                onLoadUrl(link, selectedTitle ?: if (com.watch.app.core.contracts.readMagnetSource(link) != null) "Torrent video" else link)
                                url = ""
                                selectedTitle = null
                                error = null
                            } catch (e: kotlinx.coroutines.CancellationException) {
                                throw e
                            } catch (e: Exception) {
                                error = e.message ?: "Could not load this video."
                            } finally {
                                busy = false
                            }
                        }
                    }
                })
            }
            RoomExampleSourcePicker(enabled = !busy) { source ->
                url = source.url
                selectedTitle = source.title
                error = null
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchSecondaryButton("Stream a file", onChooseFile, modifier = Modifier.weight(1f), leadingIcon = WatchIcons.Film01)
                if (onAddMedia != null) WatchSecondaryButton("Add media", onAddMedia, modifier = Modifier.weight(1f), leadingIcon = WatchIcons.PlusSign)
            }
            if (onInvite != null) WatchSecondaryButton("Invite people", onInvite, leadingIcon = WatchIcons.Link01)
            error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
        }
    }
}
