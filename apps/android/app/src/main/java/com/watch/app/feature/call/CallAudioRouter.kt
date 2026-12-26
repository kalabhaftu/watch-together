package com.watch.app.feature.call

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioDeviceCallback
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper

enum class CallAudioOutput {
    AUTO,
    SPEAKER,
    EARPIECE_OR_BLUETOOTH,
}

enum class CallAudioFocus { GAINED, DUCKED, LOST }

class CallAudioRouter(private val context: Context, private val onFocusChanged: (CallAudioFocus) -> Unit) {
    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private var focusRequest: AudioFocusRequest? = null
    private var generation = 0
    private var output = CallAudioOutput.AUTO
    private var scoStarted = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private val devicesChanged = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>) = refreshOutput()
        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>) = refreshOutput()
    }

    private fun refreshOutput() {
        if (focusRequest != null) applyOutput(output)
    }

    fun acquireCallAudio(output: CallAudioOutput = CallAudioOutput.AUTO) {
        check(focusRequest == null) { "Call audio is already active." }
        val requestGeneration = ++generation
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(attrs)
            .setOnAudioFocusChangeListener({ change ->
                if (requestGeneration == generation) {
                    when (change) {
                        AudioManager.AUDIOFOCUS_GAIN -> onFocusChanged(CallAudioFocus.GAINED)
                        AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> onFocusChanged(CallAudioFocus.DUCKED)
                        AudioManager.AUDIOFOCUS_LOSS, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> onFocusChanged(CallAudioFocus.LOST)
                    }
                }
            }, mainHandler)
            .build()
        check(audioManager.requestAudioFocus(req) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            "Android could not grant call audio focus. Try again when Watch is in the foreground."
        }
        focusRequest = req
        audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
        audioManager.registerAudioDeviceCallback(devicesChanged, mainHandler)
        applyOutput(output)
    }

    fun applyOutput(output: CallAudioOutput) {
        this.output = output
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val bluetoothAllowed = context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED
            val devices = runCatching { audioManager.availableCommunicationDevices }.getOrDefault(emptyList())
            val target = when (output) {
                CallAudioOutput.SPEAKER -> devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
                CallAudioOutput.EARPIECE_OR_BLUETOOTH -> devices.firstOrNull {
                    (bluetoothAllowed && (it.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                        it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO)) ||
                        it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                } ?: devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE }
                CallAudioOutput.AUTO -> devices.firstOrNull {
                    (bluetoothAllowed && (it.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                        it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO)) ||
                        it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                } ?: devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
            }
            if (target != null) {
                runCatching { audioManager.setCommunicationDevice(target) }
            }
        } else {
            @Suppress("DEPRECATION")
            runCatching {
                val headset = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
                    .any { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO }
                val useSco = output != CallAudioOutput.SPEAKER && headset
                if (useSco && !scoStarted) {
                    audioManager.startBluetoothSco()
                    audioManager.isBluetoothScoOn = true
                    scoStarted = true
                } else if (!useSco && scoStarted) {
                    audioManager.isBluetoothScoOn = false
                    audioManager.stopBluetoothSco()
                    scoStarted = false
                }
                audioManager.isSpeakerphoneOn = output == CallAudioOutput.SPEAKER || (output == CallAudioOutput.AUTO && !headset)
            }
        }
    }

    fun release() {
        generation++
        val request = focusRequest ?: return
        focusRequest = null
        audioManager.unregisterAudioDeviceCallback(devicesChanged)
        audioManager.abandonAudioFocusRequest(request)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            runCatching { audioManager.clearCommunicationDevice() }
        } else {
            @Suppress("DEPRECATION")
            runCatching {
                if (scoStarted) {
                    audioManager.isBluetoothScoOn = false
                    audioManager.stopBluetoothSco()
                    scoStarted = false
                }
                audioManager.isSpeakerphoneOn = false
            }
        }
        audioManager.mode = AudioManager.MODE_NORMAL
    }
}
