package com.watch.app.feature.library

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
internal fun PrivateLibrarySubtitlePicker(
    tracks: List<SharedSubtitleTrackItem>, selectedId: String, loading: Boolean, onSelect: (String) -> Unit,
) {
    if (loading) {
        Text("Loading saved subtitles…")
        return
    }
    if (tracks.isEmpty()) return
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(selected = selectedId.isEmpty(), onClick = { onSelect("") }, label = { Text("No saved track") })
        tracks.forEach { track ->
            FilterChip(selected = selectedId == track.id, onClick = { onSelect(track.id) },
                label = { Text("${track.label} (${track.language})") })
        }
    }
}
