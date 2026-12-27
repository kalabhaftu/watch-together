package com.watch.app.feature.call

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities

enum class ScreenShareQualityMode(val label: String) {
    AUTOMATIC("Automatic"),
    EXTREME("Extreme Data Saver"),
    DATA_SAVER("Data Saver"),
    STANDARD("Standard"),
    HIGH("High"),
}

internal data class ScreenShareQualityProfile(
    val width: Int,
    val height: Int,
    val fps: Int,
    val bitrate: Int,
)

internal fun screenShareQualityForAccount(mode: String): ScreenShareQualityMode = when (mode) {
    "high" -> ScreenShareQualityMode.HIGH
    "balanced" -> ScreenShareQualityMode.STANDARD
    "data-saver" -> ScreenShareQualityMode.DATA_SAVER
    "extreme" -> ScreenShareQualityMode.EXTREME
    else -> ScreenShareQualityMode.AUTOMATIC
}

internal fun screenShareQualityProfile(context: Context, mode: ScreenShareQualityMode): ScreenShareQualityProfile {
    val resolved = if (mode == ScreenShareQualityMode.AUTOMATIC) {
        val capabilities = runCatching {
            val connectivity = context.getSystemService(ConnectivityManager::class.java)
            connectivity?.getNetworkCapabilities(connectivity.activeNetwork)
        }.getOrNull()
        when {
            capabilities == null -> ScreenShareQualityMode.EXTREME
            capabilities.linkDownstreamBandwidthKbps in 1..500 -> ScreenShareQualityMode.EXTREME
            !capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) ||
                capabilities.linkDownstreamBandwidthKbps in 1..1499 -> ScreenShareQualityMode.DATA_SAVER
            else -> ScreenShareQualityMode.STANDARD
        }
    } else mode
    return when (resolved) {
        ScreenShareQualityMode.EXTREME -> ScreenShareQualityProfile(640, 360, 3, 200_000)
        ScreenShareQualityMode.DATA_SAVER -> ScreenShareQualityProfile(640, 360, 15, 400_000)
        ScreenShareQualityMode.HIGH -> ScreenShareQualityProfile(1920, 1080, 30, 5_000_000)
        else -> ScreenShareQualityProfile(1280, 720, 15, 1_500_000)
    }
}
