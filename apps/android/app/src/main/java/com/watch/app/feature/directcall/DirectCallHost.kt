package com.watch.app.feature.directcall

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import androidx.core.content.ContextCompat
import com.watch.app.feature.call.CallConnectionStatus
import com.watch.app.feature.call.LiveKitVideoTileView

@Composable
fun DirectCallHost(controller: DirectCallController, userId: String) {
    val state by controller.state.collectAsState()
    val context = LocalContext.current
    var permissionError by remember { mutableStateOf<String?>(null) }
    var requestingCamera by remember { mutableStateOf(false) }
    var minimized by remember(state.call?.id) { mutableStateOf(false) }
    val permissions = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        if (requestingCamera) {
            requestingCamera = false
            if (result[Manifest.permission.CAMERA] == true) controller.state.value.media?.toggleCamera()
            else permissionError = "Camera permission is required to turn on video."
        } else if (result[Manifest.permission.RECORD_AUDIO] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            permissionError = null
            controller.join(enableCamera = controller.state.value.call?.kind == "video" &&
                ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
        } else permissionError = "Microphone permission is required to join the call."
    }
    val call = state.call
    if (call == null) {
        if (state.error != null) {
            AlertDialog(onDismissRequest = { controller.finish() }, title = { Text("Call unavailable") },
                text = { Text(state.error.orEmpty()) }, confirmButton = {
                    TextButton(onClick = { controller.finish() }) { Text("Close") }
                })
        }
        return
    }
    val incoming = !call.callerId.equals(userId, true)
    val media = state.media
    if (minimized) {
        Popup(alignment = Alignment.TopCenter, properties = PopupProperties(focusable = false)) {
            Surface(tonalElevation = 6.dp) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(state.peerName, Modifier.weight(1f))
                    TextButton(onClick = { minimized = false }) { Text("Open call") }
                    TextButton(onClick = { controller.finish(decline = incoming && call.status == "ringing") }) { Text("End") }
                }
            }
        }
        return
    }
    AlertDialog(
        onDismissRequest = {},
        title = { Text(if (call.kind == "video") "Video call" else "Audio call") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(state.peerName)
                Text(when {
                    call.status == "ringing" && incoming -> "Incoming call"
                    call.status == "ringing" -> "Ringing…"
                    media == null -> "Call ready to join"
                    else -> "Call in progress"
                })
                if (media != null) {
                    val callState by media.state.collectAsState()
                    val room = media.currentRoom
                    if (room != null) {
                        callState.videoTiles.forEach { tile ->
                            LiveKitVideoTileView(room, tile, Modifier.fillMaxWidth().aspectRatio(16f / 9f))
                        }
                    }
                    Text(callState.error ?: callState.status.name.lowercase())
                    if (callState.status == CallConnectionStatus.ERROR) {
                        TextButton(onClick = { media.joinCall(joinMuted = false) }) { Text("Retry connection") }
                    }
                    if (callState.status == CallConnectionStatus.CONNECTED) {
                        DirectCallAudioOutput(media, callState.audioOutput)
                        Row {
                            TextButton(onClick = media::toggleMic) { Text(if (callState.micEnabled) "Mute" else "Unmute") }
                            if (call.kind == "video") {
                                TextButton(onClick = {
                                    if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                                        media.toggleCamera()
                                    } else {
                                        requestingCamera = true
                                        permissions.launch(arrayOf(Manifest.permission.CAMERA))
                                    }
                                }) { Text(if (callState.cameraEnabled) "Camera off" else "Camera on") }
                            }
                            if (callState.cameraEnabled) TextButton(onClick = media::switchCamera) { Text("Switch") }
                        }
                    }
                }
                (permissionError ?: state.error)?.let { Text(it) }
            }
        },
        confirmButton = {
            if (media == null && (call.status == "active" || incoming)) {
                TextButton(enabled = !state.busy, onClick = {
                    permissionError = null
                    val requested = mutableListOf<String>()
                    if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
                        requested += Manifest.permission.RECORD_AUDIO
                    if (call.kind == "video" &&
                        ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
                        requested += Manifest.permission.CAMERA
                    if (requested.isEmpty()) controller.join(enableCamera = call.kind == "video")
                    else permissions.launch(requested.toTypedArray())
                }) { Text(if (incoming && call.status == "ringing") "Accept" else "Join") }
            } else {
                TextButton(enabled = !state.busy, onClick = { controller.finish() }) { Text("End call") }
            }
        },
        dismissButton = {
            if (media == null && (call.status == "active" || incoming)) {
                TextButton(enabled = !state.busy, onClick = { controller.finish(decline = incoming && call.status == "ringing") }) {
                    Text(if (incoming && call.status == "ringing") "Decline" else "End call")
                }
            } else {
                TextButton(onClick = { minimized = true }) { Text("Minimize") }
            }
        },
    )
}
