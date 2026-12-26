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
fun rememberRoomChatSoundEnabled(): Boolean {
    val context = LocalContext.current.applicationContext
    val preferences = remember(context) { RoomChatSoundPreference.preferences(context) }
    var enabled by remember(preferences) { mutableStateOf(RoomChatSoundPreference.isEnabled(context)) }
    DisposableEffect(preferences) {
        val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
            enabled = RoomChatSoundPreference.isEnabled(context)
        }
        preferences.registerOnSharedPreferenceChangeListener(listener)
        enabled = RoomChatSoundPreference.isEnabled(context)
        onDispose { preferences.unregisterOnSharedPreferenceChangeListener(listener) }
    }
    return enabled
}

@Composable
fun RoomChatSoundToggle(onEnabledChanged: (Boolean) -> Unit = {}) {
    val context = LocalContext.current.applicationContext
    val enabled = rememberRoomChatSoundEnabled()
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text("Background room chat sound", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Switch(checked = enabled, onCheckedChange = {
            RoomChatSoundPreference.setEnabled(context, it)
            onEnabledChanged(it)
        })
    }
}
