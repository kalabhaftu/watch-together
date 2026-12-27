package com.watch.app.feature.notifications

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun MediaProcessingNotificationSetting(repository: NotificationsRepository) {
    val scope = rememberCoroutineScope()
    var attempt by remember { mutableIntStateOf(0) }
    var enabled by remember { mutableStateOf<Boolean?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(repository, attempt) {
        busy = true
        error = null
        try {
            enabled = repository.getMediaProcessingPreference().enabled
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            error = "Media processing notification settings are unavailable."
        } finally {
            busy = false
        }
    }
    WatchSurfaceCard(elevated = true) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val checked = enabled
            if (checked != null) {
                PreferenceToggleRow("Media processing complete", checked, !busy) { next ->
                    scope.launch {
                        busy = true
                        error = null
                        try {
                            enabled = repository.updateMediaProcessingPreference(next).enabled
                        } catch (e: CancellationException) {
                            throw e
                        } catch (_: Exception) {
                            error = "Could not update the media processing preference."
                        } finally {
                            busy = false
                        }
                    }
                }
            } else if (busy) Text("Loading media notification preference…")
            error?.let {
                Text(it)
                WatchSecondaryButton("Retry", { attempt++ }, enabled = !busy)
            }
        }
    }
}
