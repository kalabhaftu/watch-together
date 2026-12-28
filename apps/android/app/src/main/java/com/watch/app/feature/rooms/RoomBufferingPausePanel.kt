package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.feature.player.RoomBufferingPauseRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun RoomBufferingPausePanel(repository: RoomBufferingPauseRepository) {
    val policy by repository.policy.collectAsState()
    val scope = rememberCoroutineScope()
    var attempt by remember(repository) { mutableIntStateOf(0) }
    var saving by remember(repository) { mutableStateOf(false) }
    var error by remember(repository) { mutableStateOf<String?>(null) }
    LaunchedEffect(repository, attempt) {
        try {
            repository.refresh()
            error = null
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (failure: Exception) {
            error = failure.message ?: "Could not load buffering settings."
        }
    }
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Pause for buffering", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                Switch(checked = policy?.enabled == true, enabled = policy?.canManage == true && !saving, onCheckedChange = { enabled ->
                    saving = true
                    scope.launch {
                        try {
                            repository.update(enabled)
                            error = null
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (failure: Exception) {
                            error = failure.message ?: "Could not save buffering settings."
                        } finally {
                            saving = false
                        }
                    }
                })
            }
            Text("Pause room playback when a member’s video buffers for several seconds. Resume manually.", style = MaterialTheme.typography.bodyMedium)
            error?.let {
                Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                WatchSecondaryButton("Retry", onClick = { attempt++ })
            }
        }
    }
}
