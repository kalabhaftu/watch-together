package com.watch.app.feature.shell

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.feature.auth.AuthRepository
import kotlinx.coroutines.launch

@Composable
fun HelpScreen(onBack: () -> Unit, onOpenConnection: () -> Unit) {
    Scaffold(containerColor = WatchTokens.colorBackground) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                IconButton(onClick = onBack) { WatchIcon(WatchIcons.ArrowLeft01, "Back") }
                Text("Help", style = MaterialTheme.typography.headlineLarge)
            }
            HelpSection("Guest access", listOf(
                "Can I watch without an account?" to "Open a guest-enabled invitation from the host to view supported room video while access remains valid.",
                "How do I chat or join a call?" to "Continue with a temporary guest account or sign in when prompted in the room.",
                "Why can't I see the current video?" to "Private uploads and local files require signed-in room access or matching local files.",
            ))
            HelpSection("Invitations", listOf(
                "How do I join a room?" to "Paste the full invitation link into Join a room. Enter the room password if prompted.",
                "What if my invitation stops working?" to "A link may have expired, reached its use limit, or been revoked by the owner.",
            ))
            HelpSection("Playback & Permissions", listOf(
                "How do I catch up if my video is behind?" to "Use Catch up on this device inside the room player to jump to the current room position.",
                "Who can control playback?" to "The room owner manages the source and queue, and can optionally allow members to control play/pause/seek.",
            ))
            WatchSecondaryButton(
                text = "Open connection diagnostics",
                leadingIcon = WatchIcons.Wifi01,
                onClick = onOpenConnection,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
private fun HelpSection(title: String, items: List<Pair<String, String>>) {
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(title, style = MaterialTheme.typography.titleLarge)
            items.forEach { (q, a) ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(q, style = MaterialTheme.typography.titleSmall, color = WatchTokens.colorTextPrimary)
                    Text(a, style = MaterialTheme.typography.bodyMedium, color = WatchTokens.colorTextSecondary)
                }
            }
        }
    }
}

@Composable
fun ConnectionDiagnosticsScreen(
    authRepository: AuthRepository,
    apiOrigin: String,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var apiStatus by remember { mutableStateOf("Checking…") }
    var rttMs by remember { mutableStateOf<Long?>(null) }
    var checking by remember { mutableStateOf(false) }

    val networkInfo = remember { readAndroidNetworkInfo(context) }

    fun check() {
        scope.launch {
            checking = true
            val started = System.currentTimeMillis()
            val res = authRepository.checkHealth()
            val elapsed = System.currentTimeMillis() - started
            rttMs = elapsed
            apiStatus = res.fold(
                onSuccess = { "Ready (${it.status})" },
                onFailure = { "Unavailable: ${it.message}" },
            )
            checking = false
        }
    }

    LaunchedEffect(Unit) { check() }

    Scaffold(containerColor = WatchTokens.colorBackground) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                IconButton(onClick = onBack) { WatchIcon(WatchIcons.ArrowLeft01, "Back") }
                Text("Connection status", style = MaterialTheme.typography.headlineLarge)
            }
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("API Server", style = MaterialTheme.typography.titleMedium)
                    Text(apiOrigin, style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextMuted)
                    Text("Health: $apiStatus", style = MaterialTheme.typography.bodyMedium)
                    if (rttMs != null) {
                        Text("App round-trip: ~${rttMs} ms", style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextSecondary)
                    }
                    WatchSecondaryButton(
                        text = if (checking) "Checking…" else "Re-check server",
                        busy = checking,
                        onClick = ::check,
                    )
                }
            }
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Device network", style = MaterialTheme.typography.titleMedium)
                    Text("Transport: ${networkInfo.transport}", style = MaterialTheme.typography.bodyMedium, color = WatchTokens.colorTextSecondary)
                    Text("Estimated downstream: ${networkInfo.downlinkLabel}", style = MaterialTheme.typography.bodyMedium, color = WatchTokens.colorTextSecondary)
                    Text("Validated internet: ${if (networkInfo.validated) "Yes" else "No"}", style = MaterialTheme.typography.bodyMedium, color = WatchTokens.colorTextSecondary)
                }
            }
        }
    }
}

data class AndroidNetworkSnapshot(
    val online: Boolean,
    val transport: String,
    val downlinkLabel: String,
    val validated: Boolean,
)

fun readAndroidNetworkInfo(context: Context): AndroidNetworkSnapshot {
    val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        ?: return AndroidNetworkSnapshot(false, "Unavailable", "Unknown", false)
    val network = cm.activeNetwork ?: return AndroidNetworkSnapshot(false, "Offline", "0 Mbps", false)
    val caps = cm.getNetworkCapabilities(network)
        ?: return AndroidNetworkSnapshot(false, "Offline", "Unknown", false)
    val transport = when {
        caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
        caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "Cellular"
        caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
        else -> "Other"
    }
    val downKbps = caps.linkDownstreamBandwidthKbps
    val downLabel = if (downKbps > 0) String.format("%.1f Mbps (OS estimate)", downKbps / 1000.0) else "Unknown"
    val validated = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    return AndroidNetworkSnapshot(online = true, transport = transport, downlinkLabel = downLabel, validated = validated)
}

@Composable
fun LegalDocumentScreen(
    title: String,
    isPrivacy: Boolean,
    onBack: () -> Unit,
) {
    Scaffold(containerColor = WatchTokens.colorBackground) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                IconButton(onClick = onBack) { WatchIcon(WatchIcons.ArrowLeft01, "Back") }
                Text(title, style = MaterialTheme.typography.headlineLarge)
            }
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (!isPrivacy) {
                        Text("Watch provides tools for creating private rooms, coordinating playback, and socializing with other members. Use the service respectfully and only for lawful purposes.")
                        Text("Rooms and shared content", style = MaterialTheme.typography.titleMedium)
                        Text("Room hosts and members are responsible for the links, messages, and other material they share.", color = WatchTokens.colorTextSecondary)
                        Text("Third-party media", style = MaterialTheme.typography.titleMedium)
                        Text("Watch does not host YouTube videos. Embedded YouTube playback uses YouTube's official player subject to the YouTube Terms of Service.", color = WatchTokens.colorTextSecondary)
                    } else {
                        Text("Watch processes account, session, room membership, playback state, messages, and social settings needed to operate the service.")
                        Text("When you load a YouTube video", style = MaterialTheme.typography.titleMedium)
                        Text("Watch checks embedding eligibility via its server-held YouTube Data API key before opening YouTube's privacy-enhanced embedded player.", color = WatchTokens.colorTextSecondary)
                        Text("Access, retention, and deletion", style = MaterialTheme.typography.titleMedium)
                        Text("You can export or delete your account at any time from Account Settings.", color = WatchTokens.colorTextSecondary)
                    }
                }
            }
        }
    }
}
