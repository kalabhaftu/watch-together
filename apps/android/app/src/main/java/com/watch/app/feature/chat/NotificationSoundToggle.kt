package com.watch.app.feature.chat

import android.content.SharedPreferences
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext

@Composable
fun rememberNotificationSoundEnabled(): Boolean {
    val context = LocalContext.current.applicationContext
    val preferences = remember(context) { NotificationSoundPreference.preferences(context) }
    var enabled by remember(preferences) { mutableStateOf(NotificationSoundPreference.isEnabled(context)) }
    DisposableEffect(preferences) {
        val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
            enabled = NotificationSoundPreference.isEnabled(context)
        }
        preferences.registerOnSharedPreferenceChangeListener(listener)
        enabled = NotificationSoundPreference.isEnabled(context)
        onDispose { preferences.unregisterOnSharedPreferenceChangeListener(listener) }
    }
    return enabled
}

@Composable
fun NotificationSoundToggle(onEnabledChanged: (Boolean) -> Unit = {}) {
    val context = LocalContext.current.applicationContext
    val enabled = rememberNotificationSoundEnabled()
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text("Message and notification sounds", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Switch(checked = enabled, onCheckedChange = {
            NotificationSoundPreference.setEnabled(context, it)
            onEnabledChanged(it)
        })
    }
}
