package com.watch.app.feature.player

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable

@Composable
internal fun PlaybackAudioOnlyTrackControl(state: AudioOnlyState, onSelect: (Int) -> Unit) {
    if (state.tracks.size < 2) return
    val selected = state.tracks.firstOrNull { it.id == state.selectedId } ?: return
    Text("Audio language", style = MaterialTheme.typography.titleSmall)
    PlayerOptionSelector("Audio language", selected.id, selected.label,
        state.tracks.map { it.id to it.label }, onSelect = onSelect)
}
