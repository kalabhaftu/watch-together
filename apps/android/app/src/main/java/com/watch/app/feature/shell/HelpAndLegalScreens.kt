package com.watch.app.feature.shell

import com.watch.app.core.network.rememberAndroidNetworkSnapshot
import com.watch.app.core.design.WatchColors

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
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.feature.auth.AuthRepository
import kotlinx.coroutines.launch

@Composable
fun ConnectionDiagnosticsScreen(
    authRepository: AuthRepository,
    apiOrigin: String,
    window: android.view.Window,
    onRetrySession: () -> Unit,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var apiStatus by remember { mutableStateOf("Checking…") }
    var rttMs by remember { mutableStateOf<Long?>(null) }
    var checking by remember { mutableStateOf(false) }

    val networkInfo = rememberAndroidNetworkSnapshot()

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
                    Text(apiOrigin, style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                    Text("Health: $apiStatus", style = MaterialTheme.typography.bodyMedium)
                    if (rttMs != null) {
                        Text("App round-trip: ~${rttMs} ms", style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary)
                    }
                    WatchSecondaryButton(
                        text = if (checking) "Checking…" else "Re-check server",
                        busy = checking,
                        onClick = ::check,
                    )
                    WatchSecondaryButton(text = "Refresh account session", onClick = onRetrySession)
                }
            }
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Device network", style = MaterialTheme.typography.titleMedium)
                    Text("Transport: ${networkInfo.transport}", style = MaterialTheme.typography.bodyMedium, color = WatchColors.textSecondary)
                    Text("Estimated downstream: ${networkInfo.downlinkLabel}", style = MaterialTheme.typography.bodyMedium, color = WatchColors.textSecondary)
                    Text("Validated internet: ${if (networkInfo.validated) "Yes" else "No"}", style = MaterialTheme.typography.bodyMedium, color = WatchColors.textSecondary)
                }
            }
            com.watch.app.feature.account.DevicePerformanceSettingsCard()
            AndroidFrameDiagnosticsCard(window)
        }
    }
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
                        Text("Room hosts and members are responsible for the links, messages, and other material they share.", color = WatchColors.textSecondary)
                        Text("Third-party media", style = MaterialTheme.typography.titleMedium)
                        Text("Watch does not host YouTube videos. Embedded YouTube playback uses YouTube's official player subject to the YouTube Terms of Service.", color = WatchColors.textSecondary)
                        Text("Metadata attribution", style = MaterialTheme.typography.titleMedium)
                        Text("This product uses the TMDB API but is not endorsed or certified by TMDB.", color = WatchColors.textSecondary)
                        val uriHandler = androidx.compose.ui.platform.LocalUriHandler.current
                        androidx.compose.material3.TextButton(onClick = { uriHandler.openUri("https://www.themoviedb.org") }) { Text("The Movie Database") }
                    } else {
                        Text("Watch processes account, session, room membership, playback state, messages, and social settings needed to operate the service.")
                        Text("When you load a YouTube video", style = MaterialTheme.typography.titleMedium)
                        Text("Watch checks embedding eligibility via its server-held YouTube Data API key before opening YouTube's privacy-enhanced embedded player.", color = WatchColors.textSecondary)
                        Text("Access, retention, and deletion", style = MaterialTheme.typography.titleMedium)
                        Text("You can export or delete your account at any time from Account Settings.", color = WatchColors.textSecondary)
                    }
                }
            }
        }
    }
}
