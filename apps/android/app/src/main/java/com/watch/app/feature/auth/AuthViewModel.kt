package com.watch.app.feature.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.ServerConfigStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

data class AuthUiState(
    val busy: Boolean = false,
    val message: String? = null,
    val isError: Boolean = false,
    val registrationSent: Boolean = false,
    val devVerificationToken: String? = null,
    val devResetToken: String? = null,
    val showResendVerification: Boolean = false,
)

class AuthViewModel(
    private val authRepository: AuthRepository,
    private val serverConfig: ServerConfigStore,
) : ViewModel() {

    val viewerState: StateFlow<ViewerState> = authRepository.viewer
    val apiOrigin: StateFlow<String> = serverConfig.apiOriginFlow
        .stateIn(viewModelScope, SharingStarted.Eagerly, "")

    private val _ui = MutableStateFlow(AuthUiState())
    val ui: StateFlow<AuthUiState> = _ui.asStateFlow()

    init {
        viewModelScope.launch {
            authRepository.refreshViewer()
        }
    }

    fun clearMessage() {
        _ui.value = _ui.value.copy(message = null, isError = false)
    }

    fun refreshSession() {
        viewModelScope.launch {
            authRepository.refreshViewer()
        }
    }

    fun markSignedOutLocal() {
        authRepository.markSignedOutLocal()
        clearMessage()
    }

    fun updateServerOrigin(raw: String, onSaved: () -> Unit = {}) {
        viewModelScope.launch {
            val result = serverConfig.setOrigin(raw)
            result.onSuccess { saved ->
                _ui.value = _ui.value.copy(message = "Server set to $saved", isError = false)
                authRepository.refreshViewer()
                onSaved()
            }.onFailure { err ->
                _ui.value = _ui.value.copy(message = err.message ?: "Invalid server URL.", isError = true)
            }
        }
    }

    fun resetServerOrigin() {
        viewModelScope.launch {
            val origin = serverConfig.resetToDefault()
            _ui.value = _ui.value.copy(message = "Reset server to $origin", isError = false)
            authRepository.refreshViewer()
        }
    }

    fun startGuest(onSuccess: () -> Unit) {
        if (_ui.value.busy) return
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, message = null, isError = false)
            try {
                authRepository.startGuestAccount()
                _ui.value = _ui.value.copy(busy = false)
                onSuccess()
            } catch (e: ApiException) {
                _ui.value = _ui.value.copy(busy = false, message = e.message, isError = true)
            }
        }
    }

    fun login(email: String, password: String, onSuccess: () -> Unit) {
        val trimmedEmail = email.trim()
        if (trimmedEmail.isEmpty() || password.isEmpty()) {
            _ui.value = _ui.value.copy(message = "Enter your email and password.", isError = true)
            return
        }
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, message = null, isError = false, showResendVerification = false)
            try {
                authRepository.login(trimmedEmail, password)
                _ui.value = _ui.value.copy(busy = false)
                onSuccess()
            } catch (e: ApiException) {
                val showResend = e.status == 403 && e.message.contains("verif", ignoreCase = true)
                _ui.value = _ui.value.copy(
                    busy = false,
                    message = e.message,
                    isError = true,
                    showResendVerification = showResend,
                )
            }
        }
    }

    fun register(
        displayName: String,
        username: String,
        email: String,
        password: String,
        confirmation: String,
    ) {
        val cleanName = displayName.trim()
        val cleanUser = username.trim().lowercase()
        val cleanEmail = email.trim()
        val validationError = when {
            cleanName.isEmpty() || cleanName.length > 50 -> "Enter a display name with up to 50 characters."
            !USERNAME_REGEX.matches(cleanUser) -> "Use 3–24 lowercase letters, numbers, or underscores."
            !EMAIL_REGEX.matches(cleanEmail) -> "Enter your full email address."
            password.toByteArray(Charsets.UTF_8).size > 1024 -> "Password exceeds the 1,024-byte limit."
            password.codePointCount(0, password.length) < 12 -> "Use at least 12 characters."
            password != confirmation -> "Enter the same password in both fields."
            else -> null
        }
        if (validationError != null) {
            _ui.value = _ui.value.copy(message = validationError, isError = true)
            return
        }
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, message = null, isError = false)
            try {
                val res = authRepository.register(cleanEmail, cleanUser, cleanName, password)
                val devToken = res.developmentVerificationToken ?: extractTokenFromUrl(res.developmentVerificationLink)
                _ui.value = _ui.value.copy(
                    busy = false,
                    registrationSent = true,
                    devVerificationToken = devToken,
                    message = res.message.ifBlank { "If this address is available, we'll send you a verification link." },
                    isError = false,
                )
            } catch (e: ApiException) {
                _ui.value = _ui.value.copy(busy = false, message = e.message, isError = true)
            }
        }
    }

    fun resendVerification(email: String) {
        val cleanEmail = email.trim()
        if (!EMAIL_REGEX.matches(cleanEmail)) {
            _ui.value = _ui.value.copy(message = "Enter your email address first.", isError = true)
            return
        }
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, message = null, isError = false)
            try {
                val res = authRepository.resendVerification(cleanEmail)
                val devToken = extractTokenFromUrl(res.developmentVerificationLink)
                _ui.value = _ui.value.copy(
                    busy = false,
                    devVerificationToken = devToken,
                    message = res.message.ifBlank { "If that account exists, a verification link was sent." },
                    isError = false,
                )
            } catch (e: ApiException) {
                _ui.value = _ui.value.copy(busy = false, message = e.message, isError = true)
            }
        }
    }

    fun verifyEmail(token: String, onVerified: () -> Unit) {
        val clean = extractTokenFromUrl(token) ?: token.trim()
        if (clean.isEmpty()) {
            _ui.value = _ui.value.copy(message = "Enter or paste your verification token.", isError = true)
            return
        }
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, message = null, isError = false)
            try {
                authRepository.verifyEmail(clean)
                _ui.value = _ui.value.copy(busy = false, registrationSent = false)
                onVerified()
            } catch (e: ApiException) {
                _ui.value = _ui.value.copy(busy = false, message = e.message, isError = true)
            }
        }
    }

    fun requestPasswordReset(email: String) {
        val clean = email.trim()
        if (!EMAIL_REGEX.matches(clean)) {
            _ui.value = _ui.value.copy(message = "Enter a valid email address.", isError = true)
            return
        }
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, message = null, isError = false)
            try {
                val res = authRepository.requestPasswordReset(clean)
                _ui.value = _ui.value.copy(
                    busy = false,
                    devResetToken = extractTokenFromUrl(res.developmentResetLink),
                    message = res.message.ifBlank { "If an account exists, we'll send a reset link." },
                    isError = false,
                )
            } catch (e: ApiException) {
                _ui.value = _ui.value.copy(busy = false, message = e.message, isError = true)
            }
        }
    }

    fun resetPassword(token: String, newPassword: String, confirm: String, onReset: () -> Unit) {
        val cleanToken = extractTokenFromUrl(token) ?: token.trim()
        if (cleanToken.isEmpty()) {
            _ui.value = _ui.value.copy(message = "Enter the reset token from your email.", isError = true)
            return
        }
        if (newPassword.codePointCount(0, newPassword.length) < 12) {
            _ui.value = _ui.value.copy(message = "Use at least 12 characters for your new password.", isError = true)
            return
        }
        if (newPassword != confirm) {
            _ui.value = _ui.value.copy(message = "Enter the same password in both fields.", isError = true)
            return
        }
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, message = null, isError = false)
            try {
                authRepository.resetPassword(cleanToken, newPassword)
                _ui.value = _ui.value.copy(
                    busy = false,
                    message = "Password updated. Sign in with your new password.",
                    isError = false,
                )
                onReset()
            } catch (e: ApiException) {
                _ui.value = _ui.value.copy(busy = false, message = e.message, isError = true)
            }
        }
    }

    fun resetRegistrationFlow() {
        _ui.value = _ui.value.copy(registrationSent = false, devVerificationToken = null, message = null)
    }

    companion object {
        private val USERNAME_REGEX = Regex("^[a-z0-9_]{3,24}$")
        private val EMAIL_REGEX = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

        fun extractTokenFromUrl(raw: String?): String? {
            if (raw.isNullOrBlank()) return null
            val trimmed = raw.trim()
            val tokenPattern = Regex("^[A-Za-z0-9_-]{20,128}$")
            if (tokenPattern.matches(trimmed)) return trimmed
            val parsed = trimmed.toHttpUrlOrNull() ?: return null
            val fragment = parsed.fragment?.let { android.net.Uri.parse("https://watch.invalid/?$it") }
            return sequenceOf(
                fragment?.getQueryParameter("token"), fragment?.getQueryParameter("invite"),
                parsed.queryParameter("token"), parsed.queryParameter("invite"),
            ).filterNotNull().firstOrNull { tokenPattern.matches(it) }
        }
    }
}
