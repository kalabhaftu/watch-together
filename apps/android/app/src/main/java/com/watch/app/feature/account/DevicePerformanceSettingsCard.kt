package com.watch.app.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.performance.LocalDevicePerformancePreferences

@Composable
internal fun DevicePerformanceSettingsCard() {
    val preferences = LocalDevicePerformancePreferences.current
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Device performance", style = MaterialTheme.typography.titleLarge)
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Low-memory mode", modifier = Modifier.weight(1f))
                Switch(
                    checked = preferences.lowMemoryMode,
                    onCheckedChange = preferences::updateLowMemoryMode,
                )
            }
            Text(
                "Defer discovery artwork on this device until you choose to show it.",
                style = MaterialTheme.typography.bodySmall,
                color = WatchColors.textSecondary,
            )
        }
    }
}
