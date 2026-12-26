package com.watch.app.feature.auth

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.watch.app.BuildConfig
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchBrandLockup
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens

@Composable
fun LandingScreen(
    viewModel: AuthViewModel,
    onOpenHome: () -> Unit,
    onOpenLogin: () -> Unit,
    onOpenRegister: () -> Unit,
    onOpenJoin: () -> Unit,
    onOpenHelp: () -> Unit,
    onOpenTerms: () -> Unit,
    onOpenPrivacy: () -> Unit,
) {
    val viewer by viewModel.viewerState.collectAsState()
    val ui by viewModel.ui.collectAsState()
    val apiOrigin by viewModel.apiOrigin.collectAsState()
    var showServerDialog by remember { mutableStateOf(false) }

    val hasSession = viewer is ViewerState.SignedIn

    Scaffold(containerColor = WatchTokens.colorBackground) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(24.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                WatchBrandLockup(iconSize = 30.dp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (BuildConfig.DEBUG) {
                        TextButton(onClick = { showServerDialog = true }) {
                            Text("Server", color = WatchTokens.colorTextSecondary)
                        }
                    }
                    WatchSecondaryButton(
                        text = if (hasSession) "Open Watch" else "Sign in",
                        onClick = if (hasSession) onOpenHome else onOpenLogin,
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = "Watch together",
                    style = MaterialTheme.typography.displayLarge,
                    color = WatchTokens.colorTextPrimary,
                )
                Text(
                    text = "Start a private room for synced video, live chat, and calls with the people you invite.",
                    style = MaterialTheme.typography.bodyLarge,
                    color = WatchTokens.colorTextSecondary,
                )

                if (ui.message != null) {
                    WatchBanner(message = ui.message!!, isError = ui.isError)
                }

                Spacer(Modifier.height(4.dp))

                if (hasSession) {
                    WatchPrimaryButton(
                        text = "Open Watch",
                        onClick = onOpenHome,
                        leadingIcon = WatchIcons.ArrowRight01,
                        modifier = Modifier.fillMaxWidth(),
                    )
                } else {
                    WatchPrimaryButton(
                        text = if (ui.busy) "Starting guest account…" else "Continue as guest",
                        busy = ui.busy,
                        leadingIcon = WatchIcons.UserGroup,
                        onClick = { viewModel.startGuest(onOpenHome) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                WatchSecondaryButton(
                    text = "Join with an invite",
                    leadingIcon = WatchIcons.Link01,
                    onClick = onOpenJoin,
                    modifier = Modifier.fillMaxWidth(),
                )

                if (!hasSession) {
                    TextButton(
                        onClick = onOpenRegister,
                        modifier = Modifier.align(Alignment.Start),
                    ) {
                        Text("Create account", color = WatchTokens.colorTextPrimary)
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = "Inside a room",
                    style = MaterialTheme.typography.titleLarge,
                    color = WatchTokens.colorTextPrimary,
                )
                LandingFeatureCard(
                    icon = WatchIcons.PlayCircle,
                    title = "Play in sync",
                    copy = "Add a video or YouTube link. When the host pauses or skips ahead, the room follows.",
                )
                LandingFeatureCard(
                    icon = WatchIcons.Message01,
                    title = "Talk while you watch",
                    copy = "Chat in the room or join the call with your mic and camera.",
                )
                LandingFeatureCard(
                    icon = WatchIcons.Video01,
                    title = "Share your screen",
                    copy = "Share your device screen or watch together with LiveKit calls.",
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Watch",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchTokens.colorTextMuted,
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = onOpenHelp) { Text("Help", color = WatchTokens.colorTextSecondary) }
                    TextButton(onClick = onOpenTerms) { Text("Terms", color = WatchTokens.colorTextSecondary) }
                    TextButton(onClick = onOpenPrivacy) { Text("Privacy", color = WatchTokens.colorTextSecondary) }
                }
            }
        }
    }

    if (showServerDialog) {
        ServerConfigDialog(
            currentOrigin = apiOrigin,
            onDismiss = { showServerDialog = false },
            onSave = { origin ->
                viewModel.updateServerOrigin(origin) { showServerDialog = false }
            },
            onReset = {
                viewModel.resetServerOrigin()
                showServerDialog = false
            },
        )
    }
}

@Composable
private fun LandingFeatureCard(
    icon: ImageVector,
    title: String,
    copy: String,
) {
    WatchSurfaceCard {
        Row(
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.Top,
        ) {
            Surface(
                shape = RoundedCornerShape(8.dp),
                color = WatchTokens.colorElevated,
                border = BorderStroke(1.dp, WatchTokens.colorBorder),
            ) {
                WatchIcon(
                    icon = icon,
                    contentDescription = null,
                    size = 22.dp,
                    tint = WatchTokens.colorTextPrimary,
                    modifier = Modifier.padding(10.dp),
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text(copy, style = MaterialTheme.typography.bodyMedium, color = WatchTokens.colorTextSecondary)
            }
        }
    }
}

@Composable
fun ServerConfigDialog(
    currentOrigin: String,
    onDismiss: () -> Unit,
    onSave: (String) -> Unit,
    onReset: () -> Unit,
) {
    var originText by remember(currentOrigin) { mutableStateOf(currentOrigin) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        titleContentColor = WatchTokens.colorTextPrimary,
        textContentColor = WatchTokens.colorTextSecondary,
        title = { Text("API Server URL") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Set the Watch API origin for this build (e.g. http://10.0.2.2:3001, http://192.168.1.x:3001, or https://172.233.12.170:8443).",
                    style = MaterialTheme.typography.bodySmall,
                )
                WatchTextField(
                    value = originText,
                    onValueChange = { originText = it },
                    label = "API origin",
                    placeholder = "https://172.233.12.170:8443",
                )
            }
        },
        confirmButton = {
            WatchPrimaryButton(text = "Save", onClick = { onSave(originText) })
        },
        dismissButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TextButton(onClick = onReset) { Text("Reset", color = WatchTokens.colorTextSecondary) }
                TextButton(onClick = onDismiss) { Text("Cancel", color = WatchTokens.colorTextSecondary) }
            }
        },
    )
}
