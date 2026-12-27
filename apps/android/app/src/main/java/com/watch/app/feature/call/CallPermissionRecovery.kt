package com.watch.app.feature.call

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchSurfaceCard

internal enum class CallDevicePermission(val label: String) {
    MICROPHONE("Microphone"),
    CAMERA("Camera"),
}

@Composable
internal fun CallPermissionRecovery(permission: CallDevicePermission, onRetry: () -> Unit) {
    val context = LocalContext.current
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("${permission.label} permission needed", style = MaterialTheme.typography.titleMedium)
            Text("Try again to request access. If Android no longer asks, allow access in app settings.",
                style = MaterialTheme.typography.bodySmall)
            TextButton(onClick = onRetry) { Text("Try again") }
            TextButton(onClick = {
                val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", context.packageName, null))
                runCatching { context.startActivity(intent) }
            }) { Text("Open app settings") }
        }
    }
}
