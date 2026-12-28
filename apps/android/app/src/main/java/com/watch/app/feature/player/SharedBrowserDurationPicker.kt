package com.watch.app.feature.player

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import com.watch.app.core.contracts.SharedBrowserOptions

internal fun browserDurationSeconds(minutes: String, options: SharedBrowserOptions?): Int? {
    val value = minutes.toIntOrNull()?.toLong()?.times(60) ?: return null
    val minimum = options?.minimumDurationSeconds ?: return null
    return value.takeIf { it in minimum.toLong()..options.maximumDurationSeconds.toLong() }?.toInt()
}

@Composable
internal fun SharedBrowserDurationPicker(
    options: SharedBrowserOptions,
    minutes: String,
    enabled: Boolean,
    onMinutesChange: (String) -> Unit,
) {
    val maximumMinutes = options.maximumDurationSeconds / 60
    if (options.minimumDurationSeconds == null || maximumMinutes < 1) {
        Text("Session duration · server default (${options.defaultDurationSeconds} seconds)")
        return
    }
    val invalid = minutes.isNotEmpty() && browserDurationSeconds(minutes, options) == null
    OutlinedTextField(
        value = minutes,
        onValueChange = { value -> if (value.length <= 4 && value.all(Char::isDigit)) onMinutesChange(value) },
        modifier = Modifier.fillMaxWidth(),
        enabled = enabled,
        singleLine = true,
        label = { Text("Session duration in minutes") },
        supportingText = { Text("Leave blank for the server default (${options.defaultDurationSeconds} seconds). Maximum $maximumMinutes minutes.") },
        isError = invalid,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
    )
}
