package com.watch.app.feature.notifications

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.network.ApiException
import com.watch.app.feature.chat.NotificationSoundToggle
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Loads preferences independently of the inbox so a failed request can be retried. */
@Composable
internal fun NotificationPreferencesSection(
    repository: NotificationsRepository,
    onChanged: (ApiNotificationPreferences) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var preferences by remember(repository) { mutableStateOf<ApiNotificationPreferences?>(null) }
    var attempt by remember(repository) { mutableIntStateOf(0) }
    var busy by remember(repository) { mutableStateOf(false) }
    var error by remember(repository) { mutableStateOf<String?>(null) }

    LaunchedEffect(repository, attempt) {
        busy = true
        error = null
        try {
            preferences = repository.getPreferences()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = (e as? ApiException)?.message ?: "Notification preferences are unavailable."
        } finally {
            busy = false
        }
    }

    fun update(patch: ApiNotificationPreferencesPatch) {
        if (busy) return
        busy = true
        error = null
        scope.launch {
            try {
                val updated = repository.updatePreferences(patch)
                preferences = updated
                onChanged(updated)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                preferences = null
                error = "Could not confirm this preference. Refresh to check its current value."
            } finally {
                busy = false
            }
        }
    }

    Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        WatchSurfaceCard { NotificationSoundToggle() }
        val current = preferences
        when {
            current != null -> NotificationPreferencesCard(current, busy, ::update)
            busy -> CircularProgressIndicator()
            error != null -> WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(error.orEmpty())
                    WatchSecondaryButton("Retry", { attempt++ }, modifier = Modifier.fillMaxWidth())
                }
            }
        }
        NotificationEventSetting(repository, NotificationEvent.MEDIA_PROCESSING)
        NotificationEventSetting(repository, NotificationEvent.ACCOUNT_SECURITY)
    }
}
