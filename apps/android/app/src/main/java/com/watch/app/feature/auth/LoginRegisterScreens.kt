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
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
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
fun LoginScreen(
    viewModel: AuthViewModel,
    onBack: () -> Unit,
    onSignedIn: () -> Unit,
    onOpenRegister: () -> Unit,
    onOpenResetPassword: () -> Unit,
    onOpenJoin: () -> Unit,
) {
    val ui by viewModel.ui.collectAsState()
    val apiOrigin by viewModel.apiOrigin.collectAsState()
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var showServerDialog by remember { mutableStateOf(false) }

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
                if (BuildConfig.DEBUG) {
                    TextButton(onClick = { showServerDialog = true }) {
                        Text("Server", color = WatchColors.textSecondary)
                    }
                } else {
                    Spacer(Modifier.height(1.dp))
                }
            }

            Text("Sign in", style = MaterialTheme.typography.headlineLarge)
            Text(
                "Sign in to your Watch account or start as a guest.",
                style = MaterialTheme.typography.bodyMedium,
                color = WatchColors.textSecondary,
            )

            if (ui.message != null) {
                WatchBanner(message = ui.message!!, isError = ui.isError)
            }

            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    WatchTextField(
                        value = email,
                        onValueChange = { email = it; viewModel.clearMessage() },
                        label = "Email",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    )
                    WatchTextField(
                        value = password,
                        onValueChange = { password = it; viewModel.clearMessage() },
                        label = "Password",
                        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        trailingIcon = {
                            IconButton(onClick = { showPassword = !showPassword }) {
                                WatchIcon(
                                    icon = if (showPassword) WatchIcons.ViewOff else WatchIcons.View,
                                    contentDescription = if (showPassword) "Hide password" else "Show password",
                                )
                            }
                        },
                    )
                    WatchPrimaryButton(
                        text = if (ui.busy) "Signing in…" else "Sign in",
                        busy = ui.busy,
                        onClick = { viewModel.login(email, password, onSignedIn) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (ui.showResendVerification) {
                        WatchSecondaryButton(
                            text = "Resend verification email",
                            onClick = { viewModel.resendVerification(email) },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }

            WatchSecondaryButton(
                text = "Continue as guest",
                leadingIcon = WatchIcons.UserGroup,
                busy = ui.busy,
                onClick = { viewModel.startGuest(onSignedIn) },
                modifier = Modifier.fillMaxWidth(),
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                TextButton(onClick = onOpenRegister) {
                    Text("Create account", color = WatchTokens.colorTextPrimary)
                }
                TextButton(onClick = onOpenResetPassword) {
                    Text("Forgot password?", color = WatchColors.textSecondary)
                }
            }

            TextButton(onClick = onOpenJoin) {
                WatchIcon(WatchIcons.Link01, contentDescription = null, size = 16.dp)
                Text("  Join with an invite", color = WatchColors.textSecondary)
            }
        }
    }

    if (showServerDialog) {
        ServerConfigDialog(
            currentOrigin = apiOrigin,
            onDismiss = { showServerDialog = false },
            onSave = { origin -> viewModel.updateServerOrigin(origin) { showServerDialog = false } },
            onReset = {
                viewModel.resetServerOrigin()
                showServerDialog = false
            },
        )
    }
}

@Composable
fun RegisterScreen(
    viewModel: AuthViewModel,
    onBack: () -> Unit,
    onOpenLogin: () -> Unit,
    onOpenVerifyWithToken: (String?) -> Unit,
) {
    val ui by viewModel.ui.collectAsState()
    var displayName by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }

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

            if (ui.registrationSent) {
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        WatchIcon(WatchIcons.Mail01, contentDescription = null, size = 28.dp)
                        Text(
                            text = if (ui.devVerificationToken != null) "Verify your email" else "Check your email",
                            style = MaterialTheme.typography.headlineMedium,
                        )
                        Text(
                            text = ui.message ?: "We sent a verification link to your email.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = WatchColors.textSecondary,
                        )
                        WatchPrimaryButton(
                            text = "Enter verification token",
                            onClick = { onOpenVerifyWithToken(ui.devVerificationToken) },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        WatchSecondaryButton(
                            text = "Back to sign up",
                            onClick = { viewModel.resetRegistrationFlow() },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            } else {
                Text("Create account", style = MaterialTheme.typography.headlineLarge)
                Text(
                    "Choose a username and email. Passwords require at least 12 characters.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = WatchColors.textSecondary,
                )

                if (ui.message != null) {
                    WatchBanner(message = ui.message!!, isError = ui.isError)
                }

                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        WatchTextField(
                            value = displayName,
                            onValueChange = { displayName = it; viewModel.clearMessage() },
                            label = "Display name",
                        )
                        WatchTextField(
                            value = username,
                            onValueChange = { username = it; viewModel.clearMessage() },
                            label = "Username",
                            supportingText = "3–24 lowercase letters, numbers, or underscores",
                        )
                        WatchTextField(
                            value = email,
                            onValueChange = { email = it; viewModel.clearMessage() },
                            label = "Email",
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                        )
                        WatchTextField(
                            value = password,
                            onValueChange = { password = it; viewModel.clearMessage() },
                            label = "Password",
                            supportingText = "At least 12 characters",
                            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                            trailingIcon = {
                                IconButton(onClick = { showPassword = !showPassword }) {
                                    WatchIcon(
                                        icon = if (showPassword) WatchIcons.ViewOff else WatchIcons.View,
                                        contentDescription = "Toggle password visibility",
                                    )
                                }
                            },
                        )
                        WatchTextField(
                            value = confirmation,
                            onValueChange = { confirmation = it; viewModel.clearMessage() },
                            label = "Confirm password",
                            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        )
                        WatchPrimaryButton(
                            text = if (ui.busy) "Creating account…" else "Create account",
                            busy = ui.busy,
                            onClick = { viewModel.register(displayName, username, email, password, confirmation) },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Already have an account?", color = WatchColors.textSecondary)
                    TextButton(onClick = onOpenLogin) {
                        Text("Sign in", color = WatchTokens.colorTextPrimary)
                    }
                }
            }
        }
    }
}
