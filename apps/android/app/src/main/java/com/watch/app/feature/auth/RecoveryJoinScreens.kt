package com.watch.app.feature.auth

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchBrandLockup
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.launch

@Composable
fun VerifyEmailScreen(
    viewModel: AuthViewModel,
    initialToken: String?,
    onBack: () -> Unit,
    onVerified: () -> Unit,
) {
    val ui by viewModel.ui.collectAsState()
    var token by remember(initialToken) { mutableStateOf(initialToken.orEmpty()) }
    var resendEmail by remember { mutableStateOf("") }

    Scaffold(containerColor = WatchTokens.colorBackground) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) {
                    WatchIcon(WatchIcons.ArrowLeft01, contentDescription = "Back")
                }
                WatchBrandLockup(iconSize = 24.dp)
                Spacer(Modifier.height(1.dp))
            }

            Text("Verify email", style = MaterialTheme.typography.headlineLarge)
            Text(
                "Paste the verification token or link from your email.",
                style = MaterialTheme.typography.bodyMedium,
                color = WatchColors.textSecondary,
            )

            if (ui.message != null) {
                WatchBanner(message = ui.message!!, isError = ui.isError)
            }

            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    WatchTextField(
                        value = token,
                        onValueChange = { token = it; viewModel.clearMessage() },
                        label = "Verification token or link",
                    )
                    WatchPrimaryButton(
                        text = "Verify email",
                        busy = ui.busy,
                        onClick = { viewModel.verifyEmail(token, onVerified) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Need a new link?", style = MaterialTheme.typography.titleMedium)
                    WatchTextField(
                        value = resendEmail,
                        onValueChange = { resendEmail = it },
                        label = "Email",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    )
                    WatchSecondaryButton(
                        text = "Resend verification",
                        busy = ui.busy,
                        onClick = { viewModel.resendVerification(resendEmail) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@Composable
fun ResetPasswordScreen(
    viewModel: AuthViewModel,
    initialToken: String? = null,
    onBack: () -> Unit,
    onPasswordReset: () -> Unit,
) {
    val ui by viewModel.ui.collectAsState()
    var email by remember { mutableStateOf("") }
    var token by remember(initialToken, ui.devResetToken) { mutableStateOf(initialToken ?: ui.devResetToken.orEmpty()) }
    var newPassword by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }

    Scaffold(containerColor = WatchTokens.colorBackground) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) {
                    WatchIcon(WatchIcons.ArrowLeft01, contentDescription = "Back")
                }
                WatchBrandLockup(iconSize = 24.dp)
                Spacer(Modifier.height(1.dp))
            }

            Text("Reset password", style = MaterialTheme.typography.headlineLarge)
            if (ui.message != null) {
                WatchBanner(message = ui.message!!, isError = ui.isError)
            }

            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("1. Request a reset link", style = MaterialTheme.typography.titleMedium)
                    WatchTextField(
                        value = email,
                        onValueChange = { email = it; viewModel.clearMessage() },
                        label = "Account email",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    )
                    WatchSecondaryButton(
                        text = "Send reset email",
                        busy = ui.busy,
                        onClick = { viewModel.requestPasswordReset(email) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("2. Set new password", style = MaterialTheme.typography.titleMedium)
                    WatchTextField(
                        value = token,
                        onValueChange = { token = it; viewModel.clearMessage() },
                        label = "Reset token or link",
                    )
                    WatchTextField(
                        value = newPassword,
                        onValueChange = { newPassword = it; viewModel.clearMessage() },
                        label = "New password (12+ chars)",
                        visualTransformation = PasswordVisualTransformation(),
                    )
                    WatchTextField(
                        value = confirmPassword,
                        onValueChange = { confirmPassword = it; viewModel.clearMessage() },
                        label = "Confirm new password",
                        visualTransformation = PasswordVisualTransformation(),
                    )
                    WatchPrimaryButton(
                        text = "Update password",
                        busy = ui.busy,
                        onClick = { viewModel.resetPassword(token, newPassword, confirmPassword, onPasswordReset) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@Composable
fun JoinInviteScreen(
    authRepository: AuthRepository,
    authViewModel: AuthViewModel,
    initialToken: String? = null,
    onBack: () -> Unit,
    onJoinedRoom: (String) -> Unit,
    onJoinedGuestRoom: (String) -> Unit,
    onOpenLogin: () -> Unit,
) {
    val viewer by authRepository.viewer.collectAsState()
    val scope = rememberCoroutineScope()
    var inviteInput by remember(initialToken) { mutableStateOf(initialToken.orEmpty()) }
    var password by remember { mutableStateOf("") }
    var needsPassword by remember { mutableStateOf(false) }
    var needsAuthChoice by remember { mutableStateOf(false) }
    var guestMode by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }

    fun extractInviteToken(raw: String): String? {
        val trimmed = raw.trim()
        val invitePattern = Regex("^(?:[A-Za-z0-9_-]{12}|[A-Za-z0-9_-]{21}[AQgw]|[A-Za-z0-9_-]{43})$")
        if (invitePattern.matches(trimmed)) return trimmed
        val fragMatch = Regex("#(?:invite=)?([A-Za-z0-9_-]+)$").find(trimmed)
        if (fragMatch != null) return fragMatch.groupValues[1].takeIf { invitePattern.matches(it) }
        return AuthViewModel.extractTokenFromUrl(trimmed)?.takeIf { invitePattern.matches(it) }
    }

    fun submit(asGuestLink: Boolean) {
        val token = extractInviteToken(inviteInput)
        if (token == null) {
            message = "Paste the full Watch invitation link or 43-character invite token."
            return
        }
        guestMode = asGuestLink
        scope.launch {
            busy = true
            message = null
            try {
                if (asGuestLink) {
                    val roomId = authRepository.joinRoomAsLinkGuest(token, password.takeIf { needsPassword })
                    onJoinedGuestRoom(roomId)
                } else {
                    val room = authRepository.joinRoomAsMember(token, password.takeIf { needsPassword })
                    onJoinedRoom(room.id)
                }
            } catch (e: ApiException) {
                when {
                    e.code == "ROOM_PASSWORD_INVALID" -> {
                        needsPassword = true
                        message = e.message
                    }
                    !asGuestLink && e.status == 401 -> {
                        needsAuthChoice = true
                        message = null
                    }
                    else -> message = e.message
                }
            } finally {
                busy = false
            }
        }
    }

    Scaffold(containerColor = WatchTokens.colorBackground) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) {
                    WatchIcon(WatchIcons.ArrowLeft01, contentDescription = "Back")
                }
                WatchBrandLockup(iconSize = 24.dp)
                Spacer(Modifier.height(1.dp))
            }

            Text("Join a room", style = MaterialTheme.typography.headlineLarge)
            Text(
                "Paste a room invitation link or token.",
                style = MaterialTheme.typography.bodyMedium,
                color = WatchColors.textSecondary,
            )

            if (message != null) {
                WatchBanner(message = message!!, isError = true)
            }

            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    WatchTextField(
                        value = inviteInput,
                        onValueChange = { inviteInput = it; message = null; needsPassword = false; needsAuthChoice = false },
                        label = "Invitation link or token",
                        placeholder = "https://.../join#...",
                    )
                    if (needsPassword) {
                        WatchTextField(
                            value = password,
                            onValueChange = { password = it },
                            label = "Room password",
                            visualTransformation = PasswordVisualTransformation(),
                        )
                    }
                    WatchPrimaryButton(
                        text = if (busy) "Checking invitation…" else if (viewer is ViewerState.SignedIn) "Join room" else "Continue",
                        busy = busy,
                        leadingIcon = WatchIcons.MeetingRoom,
                        onClick = { submit(asGuestLink = guestMode && viewer !is ViewerState.SignedIn) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            if (needsAuthChoice && viewer !is ViewerState.SignedIn) {
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Watch this room", style = MaterialTheme.typography.titleLarge)
                        Text(
                            "Watch with this invitation link, or use an account to chat, call, and keep your rooms.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = WatchColors.textSecondary,
                        )
                        WatchPrimaryButton(
                            text = "Watch with this link",
                            leadingIcon = WatchIcons.MeetingRoom,
                            busy = busy,
                            onClick = { submit(asGuestLink = true) },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        WatchSecondaryButton(
                            text = "Continue with a guest account",
                            leadingIcon = WatchIcons.UserGroup,
                            busy = busy,
                            onClick = {
                                authViewModel.startGuest {
                                    submit(asGuestLink = false)
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        WatchSecondaryButton(
                            text = "Sign in",
                            onClick = onOpenLogin,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
        }
    }
}
