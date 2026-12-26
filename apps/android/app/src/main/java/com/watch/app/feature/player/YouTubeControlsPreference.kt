package com.watch.app.feature.player

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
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
import com.watch.app.core.design.WatchBanner
import kotlinx.coroutines.launch

@Composable
internal fun YouTubeControlsPreference(controller: RoomPlaybackController, mode: String, onSaved: () -> Unit) {
    val scope = rememberCoroutineScope()
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    Text("YouTube controls", style = MaterialTheme.typography.titleSmall)
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("watch" to "Watch controls", "native" to "Both", "youtube" to "YouTube only").forEach { (value, label) ->
            FilterChip(
                selected = mode == value,
                enabled = !saving,
                onClick = {
                    if (mode != value) scope.launch {
                        saving = true
                        error = null
                        try {
                            controller.saveYouTubeControlsMode(value)
                            onSaved()
                        } catch (e: Exception) {
                            error = e.message ?: "Could not update YouTube controls."
                        } finally {
                            saving = false
                        }
                    }
                },
                label = { Text(label) },
            )
        }
    }
    error?.let { WatchBanner(message = it, isError = true) }
}
