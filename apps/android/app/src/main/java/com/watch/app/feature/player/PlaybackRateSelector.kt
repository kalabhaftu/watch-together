package com.watch.app.feature.player

import androidx.compose.runtime.Composable

@Composable
internal fun PlaybackRateSelector(state: PlayerUiState, enabled: Boolean, onSelect: (Double) -> Unit) {
    val current = state.snapshot?.playbackRate ?: 1.0
    val rates = PlaybackRateOptions.forPlayer(state.youTubeVideoId != null, state.youTubeRates, current)
    PlayerOptionSelector(
        label = "Playback speed",
        selected = current,
        selectedLabel = PlaybackRateOptions.label(current),
        options = rates.map { it to PlaybackRateOptions.label(it) },
        enabled = enabled,
        onSelect = onSelect,
    )
}
