package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt

@Composable
internal fun NativePlaybackInfoPanel(info: NativePlaybackInfo?) {
    var expanded by remember { mutableStateOf(false) }
    Column {
        TextButton(onClick = { expanded = !expanded }) {
            Text(if (expanded) "Hide video information" else "Video information")
        }
        if (expanded) {
            if (info == null) {
                Text("Video information is unavailable until the local player is ready.", style = MaterialTheme.typography.bodySmall)
            } else {
                val dimensions = if (info.width != null && info.height != null) "${info.width} × ${info.height}" else "Unavailable"
                val buffer = info.bufferedAheadMs?.let { "${(it / 100.0).roundToInt() / 10.0} s" } ?: "Unavailable"
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    listOf(
                        "Decoded dimensions" to dimensions,
                        "Buffered ahead" to buffer,
                        "Playback speed" to "${info.playbackSpeed}×",
                        "Dropped frames" to info.droppedFrames.toString(),
                    ).forEach { (label, value) ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(label, style = MaterialTheme.typography.bodySmall)
                            Text(value, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
    }
}
