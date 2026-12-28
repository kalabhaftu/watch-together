package com.watch.app.feature.directcall

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import com.watch.app.feature.call.CallAudioOutput
import com.watch.app.feature.call.LiveKitCallManager

/** Selects the communication output through the call manager's audio router. */
@Composable
fun DirectCallAudioOutput(manager: LiveKitCallManager, selected: CallAudioOutput) {
    val context = LocalContext.current
    var expanded by remember { mutableStateOf(false) }
    var pending by remember { mutableStateOf<CallAudioOutput?>(null) }
    var bluetoothDenied by remember { mutableStateOf(false) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        bluetoothDenied = !granted
        pending?.let(manager::setAudioOutput)
        pending = null
    }
    val outputs = listOf(
        CallAudioOutput.AUTO to "Auto",
        CallAudioOutput.SPEAKER to "Speaker",
        CallAudioOutput.EARPIECE_OR_BLUETOOTH to "Bluetooth / earpiece",
    )
    Box {
        TextButton(onClick = { expanded = true }) {
            Text("Audio output · ${outputs.first { it.first == selected }.second}")
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            outputs.forEach { (output, label) ->
                DropdownMenuItem(
                    text = { Text(if (output == selected) "$label · Selected" else label) },
                    onClick = {
                        expanded = false
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && output != CallAudioOutput.SPEAKER &&
                            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
                        ) {
                            pending = output
                            permission.launch(Manifest.permission.BLUETOOTH_CONNECT)
                        } else {
                            bluetoothDenied = false
                            manager.setAudioOutput(output)
                        }
                    },
                )
            }
        }
    }
    if (bluetoothDenied) Text("Bluetooth permission was denied. Built-in or wired output will be used.")
}
