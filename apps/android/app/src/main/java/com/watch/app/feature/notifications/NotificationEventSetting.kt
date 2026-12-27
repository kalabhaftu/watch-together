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
internal fun NotificationEventSetting(repository: NotificationsRepository, event: NotificationEvent) {
    val scope = rememberCoroutineScope()
    var attempt by remember { mutableIntStateOf(0) }
    var enabled by remember { mutableStateOf<Boolean?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(repository, event, attempt) {
        busy = true
        error = null
        try {
            enabled = repository.getEventPreference(event).enabled
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            error = "Notification settings are unavailable."
        } finally {
            busy = false
        }
    }
    WatchSurfaceCard(elevated = true) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val checked = enabled
            if (checked != null) {
                PreferenceToggleRow(event.label, checked, !busy) { next ->
                    scope.launch {
                        busy = true
                        error = null
                        try {
                            enabled = repository.updateEventPreference(event, next).enabled
                        } catch (e: CancellationException) {
                            throw e
                        } catch (_: Exception) {
                            enabled = null
                            error = "Could not confirm this preference. Refresh to check its current value."
                        } finally {
                            busy = false
                        }
                    }
                }
            } else if (busy) Text("Loading notification preference…")
            error?.let {
                Text(it)
                WatchSecondaryButton("Retry", { attempt++ }, enabled = !busy)
            }
        }
    }
}
