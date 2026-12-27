package com.watch.app.feature.player

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import com.watch.app.core.design.WatchPrimaryButton

@Composable
internal fun FileStreamAudioConsent(onDismiss: () -> Unit, onAllowed: () -> Unit, onDenied: () -> Unit) {
    val context = LocalContext.current
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) onAllowed() else onDenied()
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Share file audio?") },
        text = {
            Text("LiveKit needs microphone permission to run its audio clock. Microphone samples are discarded and only the selected file's audio is shared. Android may show the microphone indicator while streaming.")
        },
        confirmButton = {
            WatchPrimaryButton("Continue", onClick = {
                if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    onAllowed()
                } else permission.launch(Manifest.permission.RECORD_AUDIO)
            })
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
