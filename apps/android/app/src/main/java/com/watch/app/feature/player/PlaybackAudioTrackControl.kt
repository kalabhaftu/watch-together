package com.watch.app.feature.player

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable

@Composable
internal fun PlaybackAudioTrackControl(
    tracks: List<AudioTrackOption>,
    manualSelection: Boolean,
    onSelect: (AudioTrackOption?) -> Unit,
) {
    if (tracks.size < 2) return
    val active = tracks.firstOrNull { it.selected }
    val selected = if (manualSelection) active else null
    Text("Audio language", style = MaterialTheme.typography.titleSmall)
    val options: List<Pair<AudioTrackOption?, String>> =
        listOf(null to "Automatic") + tracks.map { it to it.label }
    PlayerOptionSelector("Audio language", selected, selected?.label ?: "Automatic", options, onSelect = onSelect)
}
