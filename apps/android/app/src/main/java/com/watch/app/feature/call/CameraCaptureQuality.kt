package com.watch.app.feature.call

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper

enum class CameraQualityMode(val label: String) {
    AUTOMATIC("Automatic"),
    DATA_SAVER("Data saver"),
    STANDARD("Standard"),
    HIGH("High"),
}

/** Capture targets shared with the Web camera quality policy. */
enum class CameraCaptureProfile(val label: String, val width: Int, val height: Int, val fps: Int) {
    LOW("180p", 320, 180, 15),
    MEDIUM("360p", 640, 360, 20),
    STANDARD("540p", 960, 540, 24),
    HIGH("720p", 1280, 720, 30),
}

internal data class CameraNetworkEstimate(val online: Boolean, val metered: Boolean, val downstreamKbps: Int)

internal fun cameraQualityForAccount(mode: String): CameraQualityMode = when (mode) {
    "high" -> CameraQualityMode.HIGH
    "balanced" -> CameraQualityMode.STANDARD
    "data-saver", "extreme" -> CameraQualityMode.DATA_SAVER
    else -> CameraQualityMode.AUTOMATIC
}

internal fun cameraCaptureProfile(mode: CameraQualityMode, network: CameraNetworkEstimate?): CameraCaptureProfile = when (mode) {
    CameraQualityMode.DATA_SAVER -> CameraCaptureProfile.LOW
    CameraQualityMode.STANDARD -> CameraCaptureProfile.STANDARD
    CameraQualityMode.HIGH -> CameraCaptureProfile.HIGH
    CameraQualityMode.AUTOMATIC -> when {
        network == null -> CameraCaptureProfile.MEDIUM
        !network.online || network.downstreamKbps in 1..500 -> CameraCaptureProfile.LOW
        network.metered || network.downstreamKbps in 501..1499 -> CameraCaptureProfile.MEDIUM
        else -> CameraCaptureProfile.STANDARD
    }
}

/** Uses Android's reported link estimates without sending probe traffic. */
internal class CameraNetworkMonitor(context: Context, private val onEstimate: (CameraNetworkEstimate?) -> Unit) {
    private val manager = context.getSystemService(ConnectivityManager::class.java)
    private var registered = false
    private var current: Network? = null
    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
            current = network
            publish(capabilities)
        }

        override fun onLost(network: Network) {
            if (network == current) {
                current = null
                onEstimate(CameraNetworkEstimate(false, true, 0))
            }
        }
    }

    fun start() {
        if (registered || manager == null) return
        try {
            current = manager.activeNetwork
            publish(current?.let(manager::getNetworkCapabilities))
            manager.registerDefaultNetworkCallback(callback, Handler(Looper.getMainLooper()))
            registered = true
        } catch (_: SecurityException) {
            onEstimate(null)
        }
    }

    private fun publish(capabilities: NetworkCapabilities?) {
        onEstimate(CameraNetworkEstimate(
            online = capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true,
            metered = capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) != true,
            downstreamKbps = capabilities?.linkDownstreamBandwidthKbps ?: 0,
        ))
    }

    fun close() {
        if (registered) manager?.unregisterNetworkCallback(callback)
        registered = false
        current = null
    }
}
