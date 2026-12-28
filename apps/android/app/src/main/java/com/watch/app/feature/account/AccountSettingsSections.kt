package com.watch.app.feature.account

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.AccountSession
import com.watch.app.core.contracts.AccountSettings
import com.watch.app.core.contracts.PublicUser
import com.watch.app.core.design.WatchAvatar
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens

private val DATA_SAVER_MODES = listOf("auto", "high", "balanced", "data-saver", "extreme", "audio-only")
private val YOUTUBE_MODES = listOf("watch", "native", "youtube")

@Composable
internal fun GuestAccountBanner(
    onUpgrade: () -> Unit,
    onClear: () -> Unit,
) {
    WatchSurfaceCard(borderColor = WatchTokens.colorAccent.copy(alpha = 0.6f), elevated = true) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Temporary guest session", style = MaterialTheme.typography.titleMedium)
            Text(
                "Upgrade with an email and password to keep your account, or clear this guest session.",
                style = MaterialTheme.typography.bodySmall,
                color = WatchColors.textSecondary,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchPrimaryButton(text = "Upgrade account", onClick = onUpgrade, modifier = Modifier.weight(1f))
                WatchDangerButton(text = "Clear guest", onClick = onClear, modifier = Modifier.weight(1f))
            }
        }
    }
}

@Composable
internal fun ProfileSettingsCard(
    user: PublicUser,
    photoUrl: String?,
    photoRevision: Int,
    displayName: String,
    username: String,
    busy: Boolean,
    onDisplayNameChange: (String) -> Unit,
    onUsernameChange: (String) -> Unit,
    onPickPhoto: () -> Unit,
    onRemovePhoto: () -> Unit,
    onSaveProfile: () -> Unit,
    onResendVerification: () -> Unit,
) {
    WatchSurfaceCard(elevated = true) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Profile", style = MaterialTheme.typography.titleLarge)
            if (!user.isGuest) {
                Text("Email: ${user.email}", style = MaterialTheme.typography.bodyMedium, color = WatchColors.textSecondary)
                Text(
                    if (user.emailVerifiedAt != null) "Email verified" else "Email verification pending",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textSecondary,
                )
                if (user.emailVerifiedAt == null) {
                    WatchSecondaryButton(
                        text = "Resend verification email",
                        enabled = !busy && user.email.isNotBlank(),
                        onClick = onResendVerification,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                key(photoRevision) {
                    WatchAvatar(displayName = user.profile.displayName, photoUrl = photoUrl, size = 56.dp)
                }
                Row(
                    modifier = Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    WatchSecondaryButton(
                        text = "Upload photo",
                        enabled = !busy,
                        onClick = onPickPhoto,
                        modifier = Modifier.weight(1f),
                    )
                    WatchDangerButton(text = "Remove", enabled = !busy, onClick = onRemovePhoto)
                }
            }
            WatchTextField(value = displayName, onValueChange = onDisplayNameChange, label = "Display name")
            WatchTextField(value = username, onValueChange = onUsernameChange, label = "Username")
            WatchPrimaryButton(
                text = "Save profile",
                busy = busy,
                onClick = onSaveProfile,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
internal fun PresenceSettingsCard(
    settings: AccountSettings,
    customStatus: String,
    busy: Boolean,
    onTogglePresence: (Boolean) -> Unit,
    onCustomStatusChange: (String) -> Unit,
    onSaveStatus: () -> Unit,
    onClearStatus: () -> Unit,
) {
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Presence & status", style = MaterialTheme.typography.titleLarge)
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Show presence to friends", style = MaterialTheme.typography.bodyMedium)
                    Text(
                        "Share when you are online or in a room.",
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textMuted,
                    )
                }
                Switch(
                    checked = settings.showPresenceToFriends,
                    enabled = !busy,
                    onCheckedChange = onTogglePresence,
                )
            }
            WatchTextField(
                value = customStatus,
                onValueChange = { onCustomStatusChange(it.take(80)) },
                label = "Custom status",
                placeholder = "What are you watching?",
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchPrimaryButton(
                    text = "Save status",
                    busy = busy,
                    onClick = onSaveStatus,
                    modifier = Modifier.weight(1f),
                )
                WatchSecondaryButton(text = "Clear", enabled = !busy, onClick = onClearStatus)
            }
        }
    }
}

@Composable
internal fun PlaybackSettingsCard(
    settings: AccountSettings,
    busy: Boolean,
    onSelectDataSaver: (String) -> Unit,
    onSelectYouTubeMode: (String) -> Unit,
) {
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Playback & data", style = MaterialTheme.typography.titleLarge)
            Text("Data saver mode", style = MaterialTheme.typography.titleSmall, color = WatchColors.textSecondary)
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                DATA_SAVER_MODES.forEach { mode ->
                    FilterChip(
                        selected = settings.dataSaverMode == mode,
                        enabled = !busy,
                        onClick = { onSelectDataSaver(mode) },
                        label = { Text(if (mode == "audio-only") "Audio only" else mode) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = WatchTokens.colorAction,
                            selectedLabelColor = WatchTokens.colorActionText,
                        ),
                    )
                }
            }

            Text("YouTube controls mode", style = MaterialTheme.typography.titleSmall, color = WatchColors.textSecondary)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                YOUTUBE_MODES.forEach { mode ->
                    FilterChip(
                        selected = settings.youtubeControlsMode == mode,
                        enabled = !busy,
                        onClick = { onSelectYouTubeMode(mode) },
                        label = { Text(when (mode) {
                            "watch" -> "Watch controls"
                            "native" -> "Both"
                            else -> "YouTube only"
                        }) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = WatchTokens.colorAction,
                            selectedLabelColor = WatchTokens.colorActionText,
                        ),
                    )
                }
            }
        }
    }
}

@Composable
internal fun SecuritySessionsCard(
    email: String,
    sessions: List<AccountSession>,
    onChangeEmail: () -> Unit,
    onRevokeSession: (String) -> Unit,
    onRevokeOthers: () -> Unit,
) {
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Security & sessions", style = MaterialTheme.typography.titleLarge)
            Text("Email: $email", style = MaterialTheme.typography.bodyMedium, color = WatchColors.textSecondary)
            WatchSecondaryButton(
                text = "Change email address",
                onClick = onChangeEmail,
                modifier = Modifier.fillMaxWidth(),
            )
            if (sessions.isNotEmpty()) {
                Text("Active sessions (${sessions.size})", style = MaterialTheme.typography.titleSmall)
                sessions.forEach { session ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                if (session.isCurrent) "Current device" else "Signed-in session",
                                fontWeight = FontWeight.Medium,
                            )
                            Text(
                                "Created ${session.createdAt.take(10)} · Expires ${session.expiresAt.take(10)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = WatchColors.textMuted,
                            )
                        }
                        if (!session.isCurrent) {
                            TextButton(onClick = { onRevokeSession(session.id) }) {
                                Text("Revoke", color = WatchTokens.colorError)
                            }
                        }
                    }
                }
                if (sessions.any { !it.isCurrent }) {
                    WatchDangerButton(
                        text = "Revoke other sessions",
                        onClick = onRevokeOthers,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@Composable
internal fun AccountDataCard(
    isGuest: Boolean,
    busy: Boolean,
    onExportJson: () -> Unit,
    onSignOut: () -> Unit,
    onDeleteAccount: () -> Unit,
) {
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Data & account", style = MaterialTheme.typography.titleLarge)
            WatchSecondaryButton(
                text = "Export account data (JSON)",
                busy = busy,
                onClick = onExportJson,
                modifier = Modifier.fillMaxWidth(),
            )
            WatchSecondaryButton(text = "Sign out", onClick = onSignOut, modifier = Modifier.fillMaxWidth())
            if (!isGuest) {
                WatchDangerButton(text = "Delete account", onClick = onDeleteAccount, modifier = Modifier.fillMaxWidth())
            }
        }
    }
}

@Composable
internal fun SupportToolsCard(
    onOpenHelp: () -> Unit,
    onOpenDiagnostics: () -> Unit,
) {
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Support & tools", style = MaterialTheme.typography.titleLarge)
            WatchSecondaryButton(
                text = "Help & FAQ",
                leadingIcon = WatchIcons.InformationCircle,
                onClick = onOpenHelp,
                modifier = Modifier.fillMaxWidth(),
            )
            WatchSecondaryButton(
                text = "Connection diagnostics",
                leadingIcon = WatchIcons.Wifi01,
                onClick = onOpenDiagnostics,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}
