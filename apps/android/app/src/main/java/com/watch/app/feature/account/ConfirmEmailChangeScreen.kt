package com.watch.app.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.feature.auth.AuthViewModel
import kotlinx.coroutines.launch

@Composable
fun ConfirmEmailChangeScreen(
    initialToken: String?,
    repository: AccountRepository,
    onBack: () -> Unit,
    onConfirmed: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var token by remember(initialToken) { mutableStateOf(initialToken.orEmpty()) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    Column(
        modifier = Modifier.fillMaxSize().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Confirm email change", style = MaterialTheme.typography.headlineLarge, color = WatchTokens.colorTextPrimary)
        WatchTextField(value = token, onValueChange = { token = it; error = null }, label = "Confirmation token or link")
        error?.let { WatchBanner(message = it, isError = true) }
        WatchPrimaryButton(
            text = "Confirm email change", busy = busy,
            enabled = AuthViewModel.extractTokenFromUrl(token) != null,
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                scope.launch {
                    busy = true
                    runCatching { repository.confirmEmailChange(token) }
                        .onSuccess { onConfirmed() }
                        .onFailure { error = it.message ?: "Could not confirm the email change." }
                    busy = false
                }
            },
        )
        WatchSecondaryButton(text = "Back", onClick = onBack)
    }
}
