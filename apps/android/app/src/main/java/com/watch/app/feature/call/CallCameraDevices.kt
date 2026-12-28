package com.watch.app.feature.call

import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.os.Handler
import android.os.Looper
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import io.livekit.android.room.track.CameraPosition

private data class CameraInput(val id: String, val label: String, val position: CameraPosition)

private fun cameraInputs(manager: CameraManager): List<CameraInput> = runCatching {
    val counts = mutableMapOf<String, Int>()
    manager.cameraIdList.mapNotNull { id ->
        val facing = runCatching {
            manager.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING)
        }.getOrNull() ?: return@mapNotNull null
        val label = when (facing) {
            CameraCharacteristics.LENS_FACING_FRONT -> "Front"
            CameraCharacteristics.LENS_FACING_BACK -> "Back"
            else -> "External"
        }
        val number = (counts[label] ?: 0) + 1
        counts[label] = number
        CameraInput(id, "$label camera $number", if (label == "Front") CameraPosition.FRONT else CameraPosition.BACK)
    }
}.getOrDefault(emptyList())

@Composable
internal fun CallCameraDevicePicker(state: CallUiState, onSelect: (String?, CameraPosition) -> Unit) {
    val context = LocalContext.current.applicationContext
    val manager = remember(context) { context.getSystemService(Context.CAMERA_SERVICE) as? CameraManager }
    var inputs by remember(manager) { mutableStateOf(manager?.let(::cameraInputs).orEmpty()) }
    var expanded by remember { mutableStateOf(false) }
    DisposableEffect(manager) {
        val callback = object : CameraManager.AvailabilityCallback() {
            override fun onCameraAvailable(cameraId: String) { inputs = manager?.let(::cameraInputs).orEmpty() }
            override fun onCameraUnavailable(cameraId: String) { inputs = manager?.let(::cameraInputs).orEmpty() }
        }
        if (manager != null) runCatching { manager.registerAvailabilityCallback(callback, Handler(Looper.getMainLooper())) }
        onDispose { if (manager != null) runCatching { manager.unregisterAvailabilityCallback(callback) } }
    }
    val selected = inputs.find { it.id == state.cameraDeviceId }?.label
        ?: if (state.cameraDeviceId != null) "Camera unavailable"
        else if (state.cameraPosition == CameraPosition.FRONT) "Default front camera" else "Default back camera"
    Column {
        Text("Camera device", style = MaterialTheme.typography.titleSmall)
        TextButton(onClick = { expanded = true }) { Text(selected) }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            CameraPosition.entries.forEach { position ->
                DropdownMenuItem(
                    text = { Text(if (position == CameraPosition.FRONT) "Default front camera" else "Default back camera") },
                    onClick = { expanded = false; onSelect(null, position) },
                )
            }
            inputs.forEach { input ->
                DropdownMenuItem(
                    text = { Text(input.label) },
                    onClick = { expanded = false; onSelect(input.id, input.position) },
                )
            }
        }
    }
}
