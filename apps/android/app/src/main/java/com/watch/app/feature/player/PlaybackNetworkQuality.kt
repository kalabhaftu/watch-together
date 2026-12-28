package com.watch.app.feature.player

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper
import androidx.media3.common.Player

/** Applies account limits to automatic selection. Explicit quality choices bypass these limits. */
internal fun automaticPlaybackMaxHeight(mode: String, networkCap: Int?): Int? {
    if (mode == "high") return null
    val accountCap = when (mode) {
        "balanced" -> 720
        "data-saver" -> 480
        "extreme", "audio-only" -> 144
        else -> null
    }
    return listOfNotNull(accountCap, networkCap).minOrNull()
}

internal fun applyPlaybackHeightLimit(player: Player, height: Int?) {
    player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
        .clearVideoSizeConstraints()
        .apply { if (height != null) setMaxVideoSize(Int.MAX_VALUE, height) }
        .build()
}

/** Observes the default network's reported link bandwidth without sending probe traffic. */
internal class PlaybackNetworkQualityMonitor(
    context: Context,
    private val onBandwidthChanged: (Int?) -> Unit = {},
    private val onCapChanged: (Int?) -> Unit,
) {
    private val connectivity = context.getSystemService(ConnectivityManager::class.java)
    private var registered = false
    private var currentNetwork: Network? = null
    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
            currentNetwork = network
            update(capabilities)
        }

        override fun onLost(network: Network) {
            if (currentNetwork == network) {
                currentNetwork = null
                onBandwidthChanged(null)
                onCapChanged(null)
            }
        }
    }

    fun start() {
        if (registered || connectivity == null) return
        try {
            currentNetwork = connectivity.activeNetwork
            update(connectivity.getNetworkCapabilities(currentNetwork))
            connectivity.registerDefaultNetworkCallback(callback, Handler(Looper.getMainLooper()))
            registered = true
        } catch (_: SecurityException) {
            onBandwidthChanged(null)
            onCapChanged(null)
        }
    }

    private fun update(capabilities: NetworkCapabilities?) {
        val kbps = capabilities?.linkDownstreamBandwidthKbps ?: 0
        onBandwidthChanged(kbps.takeIf { it > 0 })
        onCapChanged(when {
            kbps in 1..250 -> 144
            kbps in 251..500 -> 240
            kbps in 501..1499 -> 480
            else -> null
        })
    }

    fun close() {
        if (registered) {
            connectivity?.unregisterNetworkCallback(callback)
            registered = false
        }
    }
}
