package com.watch.app.feature.rooms

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.feature.player.PlaybackSyncClock
import kotlinx.coroutines.delay

@Composable
fun GuestPlaybackControls(
    snapshot: PlaybackSnapshot,
    offsetMs: Long,
    durationMs: Long,
    busy: Boolean,
    onCommand: (GuestPlaybackIntent) -> Unit,
) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var dragging by remember(snapshot.revision) { mutableStateOf<Float?>(null) }
    LaunchedEffect(Unit) {
        while (true) {
            now = System.currentTimeMillis()
            delay(500)
        }
    }
    val position = PlaybackSyncClock.expectedPositionMs(snapshot, offsetMs, now)
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        WatchSecondaryButton(text = if (snapshot.isPlaying) "Pause room" else "Play room", enabled = !busy, onClick = {
            onCommand(if (snapshot.isPlaying) GuestPlaybackIntent.Pause else GuestPlaybackIntent.Play)
        })
        if (durationMs > 0) {
            val max = durationMs.coerceAtMost(604_800_000L).toFloat()
            Slider(value = (dragging ?: position.toFloat()).coerceIn(0f, max), onValueChange = { dragging = it },
                onValueChangeFinished = {
                    dragging?.let { onCommand(GuestPlaybackIntent.Seek(it.toLong())) }
                    dragging = null
                }, valueRange = 0f..max, enabled = !busy)
        }
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(0.5, 0.75, 1.0, 1.25, 1.5, 2.0).forEach { rate ->
                FilterChip(selected = snapshot.playbackRate == rate, onClick = { onCommand(GuestPlaybackIntent.Rate(rate)) },
                    label = { Text("${rate}×") }, enabled = !busy)
            }
        }
    }
}
