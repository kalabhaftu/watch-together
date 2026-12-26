package com.watch.app.feature.account

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens

@Composable
fun GuestUpgradeDialog(
    busy: Boolean,
    onDismiss: () -> Unit,
    onUpgrade: (email: String, password: String) -> Unit,
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    val valid = email.trim().contains("@") && password.length >= 12 && password == confirm

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Upgrade guest account") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Keep your profile, rooms, and media by adding an email and password (12+ characters).",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textSecondary,
                )
                WatchTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = "Email address",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                )
                WatchTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = "Password (12+ characters)",
                    visualTransformation = PasswordVisualTransformation(),
                )
                WatchTextField(
                    value = confirm,
                    onValueChange = { confirm = it },
                    label = "Confirm password",
                    isError = confirm.isNotEmpty() && confirm != password,
                    visualTransformation = PasswordVisualTransformation(),
                )
            }
        },
        confirmButton = {
            WatchPrimaryButton(
                text = "Upgrade",
                busy = busy,
                enabled = valid,
                onClick = { onUpgrade(email, password) },
            )
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = WatchColors.textSecondary) }
        },
    )
}

@Composable
fun EmailChangeDialog(
    busy: Boolean,
    onDismiss: () -> Unit,
    onRequestChange: (newEmail: String, currentPassword: String) -> Unit,
    onConfirmToken: (token: String) -> Unit,
) {
    var newEmail by remember { mutableStateOf("") }
    var currentPassword by remember { mutableStateOf("") }
    var token by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Change email address") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                WatchTextField(
                    value = newEmail,
                    onValueChange = { newEmail = it },
                    label = "New email address",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                )
                WatchTextField(
                    value = currentPassword,
                    onValueChange = { currentPassword = it },
                    label = "Current password",
                    visualTransformation = PasswordVisualTransformation(),
                )
                WatchPrimaryButton(
                    text = "Send confirmation",
                    busy = busy,
                    enabled = newEmail.trim().contains("@") && currentPassword.isNotEmpty(),
                    onClick = { onRequestChange(newEmail, currentPassword) },
                    modifier = Modifier.fillMaxWidth(),
                )
                WatchTextField(
                    value = token,
                    onValueChange = { token = it },
                    label = "Confirmation token",
                    placeholder = "Paste token from your email",
                )
                WatchSecondaryButton(
                    text = "Confirm email change",
                    busy = busy,
                    enabled = token.trim().isNotEmpty(),
                    onClick = { onConfirmToken(token) },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {},
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Close", color = WatchColors.textSecondary) }
        },
    )
}

@Composable
fun DeleteAccountDialog(
    busy: Boolean,
    onDismiss: () -> Unit,
    onDelete: (currentPassword: String) -> Unit,
) {
    var password by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Delete account permanently?") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "This deletes your profile, sessions, rooms you own, media library, and history.",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchTokens.colorError,
                )
                WatchTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = "Current password",
                    visualTransformation = PasswordVisualTransformation(),
                )
                WatchTextField(
                    value = confirmation,
                    onValueChange = { confirmation = it },
                    label = "Type DELETE to confirm",
                    placeholder = "DELETE",
                )
            }
        },
        confirmButton = {
            WatchDangerButton(
                text = "Delete account",
                busy = busy,
                enabled = password.isNotEmpty() && confirmation == "DELETE",
                onClick = { onDelete(password) },
            )
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = WatchColors.textSecondary) }
        },
    )
}

@Composable
fun DebugServerUrlDialog(
    currentOrigin: String,
    onDismiss: () -> Unit,
    onSave: (String) -> Unit,
    onReset: () -> Unit,
) {
    var originText by remember(currentOrigin) { mutableStateOf(currentOrigin) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Server URL (Debug)") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                WatchTextField(
                    value = originText,
                    onValueChange = { originText = it },
                    label = "API origin",
                    placeholder = "http://10.0.2.2:3001",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    WatchSecondaryButton(text = "Reset default", onClick = onReset, modifier = Modifier.weight(1f))
                }
            }
        },
        confirmButton = {
            WatchPrimaryButton(text = "Save", onClick = { onSave(originText) })
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = WatchColors.textSecondary) }
        },
    )
}
