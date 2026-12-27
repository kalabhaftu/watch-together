package com.watch.app.core.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import java.util.Locale

data class AndroidNetworkSnapshot(
    val online: Boolean,
    val transport: String,
    val downlinkLabel: String,
    val validated: Boolean,
)

private val offline = AndroidNetworkSnapshot(false, "Offline", "Unknown", false)

private fun NetworkCapabilities.snapshot(): AndroidNetworkSnapshot {
    val transport = when {
        hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
        hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "Cellular"
        hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
        else -> "Other"
    }
    val downlink = linkDownstreamBandwidthKbps
    val label = if (downlink > 0) String.format(Locale.getDefault(), "%.1f Mbps (OS estimate)", downlink / 1000.0) else "Unknown"
    return AndroidNetworkSnapshot(true, transport, label, hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))
}

/** Observe the default network while the screen is composed. */
@Composable
fun rememberAndroidNetworkSnapshot(): AndroidNetworkSnapshot {
    val context = LocalContext.current.applicationContext
    val manager = remember(context) {
        context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
    }
    var snapshot by remember(manager) {
        val capabilities = manager?.activeNetwork?.let { manager.getNetworkCapabilities(it) }
        mutableStateOf(capabilities?.snapshot() ?: offline)
    }
    DisposableEffect(manager) {
        if (manager == null) return@DisposableEffect onDispose { }
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
                snapshot = capabilities.snapshot()
            }

            override fun onLost(network: Network) {
                snapshot = offline
            }
        }
        val registered = runCatching {
            manager.registerDefaultNetworkCallback(callback, Handler(Looper.getMainLooper()))
        }.isSuccess
        onDispose {
            if (registered) runCatching { manager.unregisterNetworkCallback(callback) }
        }
    }
    return snapshot
}
