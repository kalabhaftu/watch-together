package com.watch.app.feature.call

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchTokens
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import io.livekit.android.room.Room

/** The capture is rendered locally until the user explicitly shares it. */
@Composable
internal fun ScreenSharePreviewDialog(
    room: Room?,
    tile: CallVideoTile?,
    ready: Boolean,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onCancel,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Screen preview") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Only you can see this preview. Share it when you are ready.")
                if (room != null && tile != null) {
                    LiveKitVideoTileView(room, tile, Modifier.fillMaxWidth().aspectRatio(16f / 9f), fit = true)
                } else {
                    CircularProgressIndicator()
                }
            }
        },
        confirmButton = { WatchPrimaryButton("Share screen", onConfirm, enabled = room != null && tile != null && ready) },
        dismissButton = { TextButton(onClick = onCancel) { Text("Cancel") } },
    )
}
