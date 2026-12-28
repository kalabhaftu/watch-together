package com.watch.app.feature.call

import com.watch.app.core.design.WatchColors

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt
import androidx.core.content.ContextCompat
import com.watch.app.core.design.WatchAdaptiveAction
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import io.livekit.android.room.participant.ConnectionQuality

@Composable
fun CallPanel(
    callManager: LiveKitCallManager,
    onSwitchToCallMediaStage: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    CallPushToTalkSafety(callManager)
    val state by callManager.state.collectAsState()
    DisposableEffect(callManager) {
        onDispose { callManager.cancelScreenSharePreview() }
    }
    var showScreenSharePreview by remember { mutableStateOf(false) }
    var includeScreenAudio by remember { mutableStateOf(false) }
    var pendingBluetoothOutput by remember { mutableStateOf<CallAudioOutput?>(null) }
    var bluetoothDenied by remember { mutableStateOf(false) }
    var deniedPermission by remember { mutableStateOf<CallDevicePermission?>(null) }

    val bluetoothPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        bluetoothDenied = !granted
        pendingBluetoothOutput?.let { callManager.setAudioOutput(it) }
        pendingBluetoothOutput = null
    }

    fun selectAudioOutput(output: CallAudioOutput) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && output != CallAudioOutput.SPEAKER &&
            context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
        ) {
            pendingBluetoothOutput = output
            bluetoothPermissionLauncher.launch(Manifest.permission.BLUETOOTH_CONNECT)
        } else {
            bluetoothDenied = false
            callManager.setAudioOutput(output)
        }
    }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        deniedPermission = if (granted) null else CallDevicePermission.MICROPHONE
        if (state.status == CallConnectionStatus.IDLE || state.status == CallConnectionStatus.ERROR) {
            callManager.joinCall(joinMuted = !granted)
        } else if (granted) {
            callManager.toggleMic()
        }
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        deniedPermission = if (granted) null else CallDevicePermission.CAMERA
        if (granted) callManager.toggleCamera()
    }

    val screenCaptureLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        val data = result.data
        if (result.resultCode == Activity.RESULT_OK && data != null) {
            callManager.prepareScreenShare(data, includeScreenAudio)
        }
    }

    fun requestJoinCall() {
        val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
        if (hasMic) {
            callManager.joinCall(joinMuted = true)
        } else {
            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    fun requestToggleCamera() {
        val hasCam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
            PackageManager.PERMISSION_GRANTED
        if (hasCam) {
            deniedPermission = null
            callManager.toggleCamera()
        } else {
            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    LazyColumn(
        modifier = modifier.fillMaxWidth(),
        contentPadding = PaddingValues(bottom = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        deniedPermission?.let { permission ->
            item {
                CallPermissionRecovery(permission) {
                    when (permission) {
                        CallDevicePermission.MICROPHONE -> {
                            if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                                deniedPermission = null
                                if (state.status == CallConnectionStatus.IDLE || state.status == CallConnectionStatus.ERROR) {
                                    callManager.joinCall(joinMuted = false)
                                } else if (state.status == CallConnectionStatus.CONNECTED && !state.micEnabled) {
                                    callManager.toggleMic()
                                }
                            } else micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        }
                        CallDevicePermission.CAMERA -> {
                            if (state.status == CallConnectionStatus.CONNECTED && !state.cameraEnabled) requestToggleCamera()
                            else deniedPermission = null
                        }
                    }
                }
            }
        }
        if (state.error != null) {
            item { WatchBanner(message = state.error!!, isError = true) }
        }
        if (state.notice != null) {
            item { WatchBanner(message = state.notice!!) }
        }

        item {
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Room call", style = MaterialTheme.typography.titleMedium)
                            val subtitle = when (state.status) {
                                CallConnectionStatus.CONNECTED -> "${state.participants.size} connected"
                                CallConnectionStatus.CONNECTING -> "Connecting to LiveKit…"
                                CallConnectionStatus.RECONNECTING -> "Reconnecting…"
                                else -> {
                                    val count = state.roomCallState?.participants?.size ?: 0
                                    if (state.roomCallState?.available == false) {
                                        "Voice & video calls unavailable on this server."
                                    } else if (count > 0) {
                                        "$count active in call"
                                    } else {
                                        "Ready to join"
                                    }
                                }
                            }
                            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary)
                        }
                        if (state.status in setOf(CallConnectionStatus.CONNECTED, CallConnectionStatus.RECONNECTING, CallConnectionStatus.CONNECTING)) {
                            WatchDangerButton(
                                text = if (state.status == CallConnectionStatus.CONNECTING) "Cancel" else "Leave",
                                onClick = { callManager.leaveCall() },
                            )
                        } else {
                            WatchPrimaryButton(
                                text = if (state.status == CallConnectionStatus.CONNECTING) "Joining…" else "Join call",
                                busy = state.status == CallConnectionStatus.CONNECTING,
                                enabled = state.roomCallState?.available != false,
                                leadingIcon = WatchIcons.Call02,
                                onClick = ::requestJoinCall,
                            )
                        }
                    }

                    if (state.status == CallConnectionStatus.CONNECTED) {
                        BoxWithConstraints(Modifier.fillMaxWidth()) {
                            val showLabels = maxWidth >= 560.dp
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                            if (state.pushToTalkEnabled) {
                                Surface(
                                    shape = MaterialTheme.shapes.medium,
                                    color = if (state.pushToTalkActive) WatchTokens.colorAction else WatchTokens.colorElevated,
                                    modifier = Modifier.pointerInput(Unit) {
                                        detectTapGestures(
                                            onPress = {
                                                callManager.setPushToTalkPressed(true)
                                                try {
                                                    tryAwaitRelease()
                                                } finally {
                                                    callManager.setPushToTalkPressed(false)
                                                }
                                            },
                                        )
                                    },
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        WatchIcon(
                                            if (state.pushToTalkActive) WatchIcons.Mic01 else WatchIcons.MicOff01,
                                            contentDescription = "Hold to talk",
                                            size = 18.dp,
                                            tint = if (state.pushToTalkActive) WatchTokens.colorActionText else WatchTokens.colorTextPrimary,
                                        )
                                        if (showLabels) Text(
                                            text = if (state.pushToTalkActive) "Talking…" else "Hold to talk",
                                            color = if (state.pushToTalkActive) WatchTokens.colorActionText else WatchTokens.colorTextPrimary,
                                            fontWeight = FontWeight.SemiBold,
                                        )
                                    }
                                }
                            } else {
                                WatchAdaptiveAction(
                                    label = if (state.micEnabled) "Mic on" else "Mic muted",
                                    icon = if (state.micEnabled) WatchIcons.Mic01 else WatchIcons.MicOff01,
                                    showLabel = showLabels,
                                    onClick = {
                                        val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                                            PackageManager.PERMISSION_GRANTED
                                        if (hasMic) callManager.toggleMic()
                                        else micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                    },
                                )
                            }

                            WatchAdaptiveAction(
                                label = if (state.cameraEnabled) "Camera on" else "Camera off",
                                icon = if (state.cameraEnabled) WatchIcons.Video01 else WatchIcons.VideoOff,
                                showLabel = showLabels,
                                onClick = ::requestToggleCamera,
                            )

                            if (state.cameraEnabled) {
                                IconButton(onClick = { callManager.switchCamera() }) {
                                    WatchIcon(WatchIcons.Refresh01, "Flip camera")
                                }
                            }

                            WatchAdaptiveAction(
                                label = if (state.screenShareEnabled) "Stop share" else "Share screen",
                                icon = if (state.screenShareEnabled) WatchIcons.ScreenShareOff else WatchIcons.ScreenShare,
                                showLabel = showLabels,
                                onClick = {
                                    if (state.screenShareEnabled) {
                                        callManager.stopScreenShare()
                                    } else {
                                        includeScreenAudio = false
                                        showScreenSharePreview = true
                                    }
                                },
                            )
                            }
                        }
                        if (state.screenShareAudioEnabled) {
                            Text("Device audio is shared with your microphone.", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }

        item {
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Call preferences & audio output", style = MaterialTheme.typography.titleMedium)

                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        listOf(
                            CallAudioOutput.AUTO to "Auto route",
                            CallAudioOutput.SPEAKER to "Speaker",
                            CallAudioOutput.EARPIECE_OR_BLUETOOTH to "Bluetooth / Earpiece",
                        ).forEach { (mode, label) ->
                            FilterChip(
                                selected = state.audioOutput == mode,
                                onClick = { selectAudioOutput(mode) },
                                label = { Text(label) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = WatchTokens.colorAction,
                                    selectedLabelColor = WatchTokens.colorActionText,
                                ),
                            )
                        }
                    }
                    if (bluetoothDenied) Text("Bluetooth permission was denied. Watch will use a built-in or wired output.")

                    Text("Microphone level · ${(state.microphoneLevel * 100).roundToInt()}%", style = MaterialTheme.typography.titleSmall)
                    Slider(
                        value = state.microphoneLevel,
                        onValueChange = callManager::setMicrophoneLevel,
                        valueRange = 0f..1f,
                    )
                    Text(
                        "Adjust how loudly others hear your microphone in this call.",
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textSecondary,
                    )

                    Text("Camera quality", style = MaterialTheme.typography.titleSmall)
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        CameraQualityMode.entries.forEach { mode ->
                            FilterChip(
                                selected = state.cameraQuality == mode,
                                onClick = { callManager.setCameraQuality(mode) },
                                label = { Text(mode.label) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = WatchTokens.colorAction,
                                    selectedLabelColor = WatchTokens.colorActionText,
                                ),
                            )
                        }
                    }
                    Text(
                        "Target ${state.cameraCaptureProfile.label}" +
                            if (state.cameraQualityUsesAccount) " · Account default" else "",
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textSecondary,
                    )
                    CallCameraDevicePicker(state, callManager::setCameraDevice)

                    Text("Screen-share quality", style = MaterialTheme.typography.titleSmall)
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        ScreenShareQualityMode.entries.forEach { mode ->
                            FilterChip(
                                selected = state.screenShareQuality == mode,
                                onClick = { callManager.setScreenShareQuality(mode) },
                                enabled = !state.screenShareEnabled,
                                label = { Text(mode.label) },
                            )
                        }
                    }
                    Text(
                        if (state.screenShareEnabled) "Stop sharing to change quality."
                        else "Capture and encoding targets may vary by device and network.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                    CallToggleRow(
                        title = "Push to talk",
                        checked = state.pushToTalkEnabled,
                        onCheckedChange = { callManager.setPushToTalkEnabled(it) },
                    )
                    CallToggleRow(
                        title = "Auto-join muted when host starts call",
                        checked = state.autoJoinWhenHostCalls,
                        onCheckedChange = { callManager.setAutoJoinWhenHostCalls(it) },
                    )
                    CallToggleRow(
                        title = "Automatically pause camera after 15s of poor call connection",
                        checked = state.autoShutOffPoorCamera,
                        onCheckedChange = { callManager.setAutoShutOffPoorCamera(it) },
                    )
                    CallToggleRow(
                        title = "Prioritize voice on a poor connection",
                        checked = state.prioritizeVoice,
                        onCheckedChange = callManager::setPrioritizeVoice,
                    )
                    if (state.incomingCamerasPaused) Text(
                        "Incoming cameras are paused to prioritize voice.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }

        if (state.participants.isNotEmpty()) {
            item {
                Text(
                    text = "Call participants (${state.participants.size})",
                    style = MaterialTheme.typography.titleMedium,
                )
            }
            items(state.participants, key = { it.identity }) { p ->
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "${p.displayName}${if (p.isLocal) " (you)" else ""}",
                                    fontWeight = FontWeight.Medium,
                                )
                                val flags = listOfNotNull(
                                    "Speaking".takeIf { p.speaking },
                                    if (p.micEnabled) "Mic on" else "Muted",
                                    "Camera".takeIf { p.cameraEnabled },
                                    "Screen".takeIf { p.screenShareEnabled },
                                    "Poor network".takeIf { p.connectionQuality == ConnectionQuality.POOR },
                                ).joinToString(" · ")
                                Text(flags, style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary)
                            }
                            if (p.cameraEnabled || p.screenShareEnabled) {
                                TextButton(onClick = onSwitchToCallMediaStage) {
                                    Text("View", color = WatchTokens.colorAccent)
                                }
                            }
                        }

                        if (!p.isLocal) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                WatchIcon(
                                    if (p.localVolume <= 0.01f) WatchIcons.VolumeMute01 else WatchIcons.VolumeHigh,
                                    contentDescription = "Participant volume",
                                    size = 16.dp,
                                    tint = WatchColors.textSecondary,
                                )
                                Slider(
                                    value = p.localVolume,
                                    onValueChange = { callManager.setParticipantVolume(p.identity, it) },
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (state.screenPreviewStarting || state.screenPreview != null) {
        ScreenSharePreviewDialog(
            room = callManager.currentRoom,
            tile = state.screenPreview,
            ready = state.screenPreviewReady,
            onConfirm = {
                callManager.confirmScreenShare()
                onSwitchToCallMediaStage()
            },
            onCancel = callManager::cancelScreenSharePreview,
        )
    }

    if (showScreenSharePreview) {
        AlertDialog(
            onDismissRequest = { showScreenSharePreview = false },
            containerColor = WatchTokens.colorSurface,
            titleContentColor = WatchTokens.colorTextPrimary,
            textContentColor = WatchColors.textSecondary,
            title = { Text("Share your screen?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("After you confirm the preview, people in the room can see the screen or app you select, including any content displayed there.")
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && state.micEnabled && !state.pushToTalkEnabled) {
                        CallToggleRow("Include device audio", includeScreenAudio) { includeScreenAudio = it }
                        Text("Device audio is mixed with your microphone and stops if you mute it.")
                    } else {
                        Text("Device audio requires Android 10 or newer and an active microphone.")
                    }
                }
            },
            confirmButton = {
                WatchPrimaryButton(
                    text = "Continue",
                    onClick = {
                        showScreenSharePreview = false
                        val mpm = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                        screenCaptureLauncher.launch(mpm.createScreenCaptureIntent())
                    },
                )
            },
            dismissButton = {
                TextButton(onClick = { showScreenSharePreview = false }) { Text("Cancel") }
            },
        )
    }
}

@Composable
private fun CallToggleRow(
    title: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(title, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
