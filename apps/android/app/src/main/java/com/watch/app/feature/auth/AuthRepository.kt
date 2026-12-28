package com.watch.app.feature.auth

import com.watch.app.core.contracts.AccountSettings
import com.watch.app.core.contracts.AccountSettingsResponse
import com.watch.app.core.contracts.EmailOnlyRequest
import com.watch.app.core.contracts.GenericMessageResponse
import com.watch.app.core.contracts.GuestRoomIdResponse
import com.watch.app.core.contracts.GuestRoomJoinRequest
import com.watch.app.core.contracts.GuestRoomViewResponse
import com.watch.app.core.contracts.HealthResponse
import com.watch.app.core.contracts.JoinRoomRequest
import com.watch.app.core.contracts.LoginRequest
import com.watch.app.core.contracts.PublicUser
import com.watch.app.core.contracts.RegisterRequest
import com.watch.app.core.contracts.RegisterResponse
import com.watch.app.core.contracts.ResetPasswordRequest
import com.watch.app.core.contracts.RoomResponse
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.contracts.UserResponse
import com.watch.app.core.contracts.VerifyEmailRequest
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.network.sessionFingerprint
import com.watch.app.BuildConfig
import com.watch.app.feature.notifications.push.PushSignOut
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

sealed interface ViewerState {
    data object Loading : ViewerState
    data object SignedOut : ViewerState
    data class SignedIn(
        val user: PublicUser,
        val settings: AccountSettings? = null,
        val verified: Boolean = true,
        val sessionError: String? = null,
        val sessionRetryable: Boolean = false,
    ) : ViewerState
    data class Unavailable(val message: String) : ViewerState
}

class AuthRepository(
    private val http: WatchHttpClient,
    private val profiles: SessionProfileStore,
    private val pushSignOut: PushSignOut,
) {
    private val _viewer = MutableStateFlow<ViewerState>(ViewerState.Loading)
    val viewer: StateFlow<ViewerState> = _viewer.asStateFlow()

    val currentUser: PublicUser?
        get() = (_viewer.value as? ViewerState.SignedIn)?.user

    private fun sessionFingerprint() = http.cookieJar.sessionFingerprint(BuildConfig.DEFAULT_API_ORIGIN)

    suspend fun restoreCachedViewer() {
        val fingerprint = sessionFingerprint() ?: return
        val cached = profiles.load(fingerprint) ?: return
        if (_viewer.value is ViewerState.Loading && sessionFingerprint() == fingerprint) {
            _viewer.value = cached
        }
    }

    private suspend fun cacheViewer(user: PublicUser, settings: AccountSettings?, fingerprint: String? = sessionFingerprint()) {
        if (fingerprint == null || sessionFingerprint() != fingerprint) return
        profiles.save(fingerprint, user, settings)
    }

    suspend fun refreshViewer(): ViewerState {
        val fingerprint = sessionFingerprint()
        if (fingerprint == null) {
            _viewer.value = ViewerState.SignedOut
            profiles.clear()
            return _viewer.value
        }
        val user = try {
            http.get<UserResponse>("/auth/me").user
        } catch (e: ApiException) {
            if (sessionFingerprint() != fingerprint) return _viewer.value
            val current = _viewer.value as? ViewerState.SignedIn
            val next = if (e.status == 401) {
                runCatching { http.cookieJar.clearWatchSession() }
                profiles.clear()
                ViewerState.SignedOut
            } else if (current != null) {
                current.copy(
                    verified = false,
                    sessionError = e.message,
                    sessionRetryable = e.status == null || e.status in setOf(408, 425, 429) || e.status >= 500,
                )
            } else ViewerState.Unavailable(e.message)
            _viewer.value = next
            return next
        } catch (_: IllegalArgumentException) {
            val next = ViewerState.Unavailable("The server returned an invalid account response.")
            _viewer.value = next
            return next
        }
        if (sessionFingerprint() != fingerprint) return _viewer.value
        // Show the signed-in app as soon as the session is confirmed.
        val previous = (_viewer.value as? ViewerState.SignedIn)?.takeIf { it.user.id == user.id }
        _viewer.value = ViewerState.SignedIn(user, previous?.settings)
        cacheViewer(user, previous?.settings, fingerprint)
        val settings = try {
            http.get<AccountSettingsResponse>("/auth/settings").settings
        } catch (_: ApiException) {
            null
        } catch (_: IllegalArgumentException) {
            null
        }
        val current = _viewer.value
        if (settings != null && current is ViewerState.SignedIn && current.user.id == user.id &&
            sessionFingerprint() == fingerprint) {
            _viewer.value = current.copy(settings = settings)
            cacheViewer(user, settings, fingerprint)
        }
        return _viewer.value
    }

    suspend fun startGuestAccount(): PublicUser {
        val res: UserResponse = http.postEmpty("/auth/guest")
        _viewer.value = ViewerState.SignedIn(res.user, AccountSettings())
        cacheViewer(res.user, AccountSettings())
        return res.user
    }

    suspend fun login(email: String, password: String): PublicUser {
        val res: UserResponse = http.postJson("/auth/login", LoginRequest(email = email, password = password))
        val fingerprint = sessionFingerprint()
        _viewer.value = ViewerState.SignedIn(res.user)
        cacheViewer(res.user, null, fingerprint)
        val settings = runCatching { http.get<AccountSettingsResponse>("/auth/settings").settings }.getOrNull()
        if (sessionFingerprint() == fingerprint && (_viewer.value as? ViewerState.SignedIn)?.user?.id == res.user.id) {
            _viewer.value = ViewerState.SignedIn(res.user, settings)
            cacheViewer(res.user, settings, fingerprint)
        }
        return res.user
    }

    suspend fun register(
        email: String,
        username: String,
        displayName: String,
        password: String,
    ): RegisterResponse {
        return http.postJson(
            "/auth/register",
            RegisterRequest(
                email = email,
                username = username,
                displayName = displayName,
                password = password,
            ),
        )
    }

    suspend fun resendVerification(email: String): GenericMessageResponse {
        return http.postJson("/auth/resend-verification", EmailOnlyRequest(email))
    }

    suspend fun verifyEmail(token: String): PublicUser {
        val res: UserResponse = http.postJson("/auth/verify-email", VerifyEmailRequest(token))
        val fingerprint = sessionFingerprint()
        _viewer.value = ViewerState.SignedIn(res.user)
        cacheViewer(res.user, null, fingerprint)
        val settings = runCatching { http.get<AccountSettingsResponse>("/auth/settings").settings }.getOrNull()
        if (sessionFingerprint() == fingerprint && (_viewer.value as? ViewerState.SignedIn)?.user?.id == res.user.id) {
            _viewer.value = ViewerState.SignedIn(res.user, settings)
            cacheViewer(res.user, settings, fingerprint)
        }
        return res.user
    }

    suspend fun requestPasswordReset(email: String): GenericMessageResponse {
        return http.postJson("/auth/request-password-reset", EmailOnlyRequest(email))
    }

    suspend fun resetPassword(token: String, password: String): GenericMessageResponse {
        val res: GenericMessageResponse = http.postJson("/auth/reset-password", ResetPasswordRequest(token, password))
        _viewer.value = ViewerState.SignedOut
        return res
    }

    suspend fun logout() {
        pushSignOut.unregister()
        http.postNoContent("/auth/logout")
        http.cookieJar.clearAll()
        profiles.clear()
        _viewer.value = ViewerState.SignedOut
    }

    fun markSignedOutLocal() {
        http.cookieJar.clearAll()
        profiles.clear()
        _viewer.value = ViewerState.SignedOut
    }

    suspend fun joinRoomAsMember(token: String, password: String?): RoomSummary {
        val res: RoomResponse = http.postJson("/rooms/join", JoinRoomRequest(token = token, password = password))
        return res.room
    }

    suspend fun joinRoomAsLinkGuest(token: String, password: String?): String {
        val res: GuestRoomIdResponse = http.postJson(
            "/room-guest/join",
            GuestRoomJoinRequest(token = token, password = password),
        )
        return res.roomId
    }

    suspend fun loadGuestRoom(roomId: String): GuestRoomViewResponse {
        return http.get("/room-guest/$roomId")
    }

    suspend fun promoteGuestSeat(roomId: String): RoomSummary {
        val res: RoomResponse = http.postEmpty("/room-guest/$roomId/promote")
        return res.room
    }

    suspend fun checkHealth(): Result<HealthResponse> {
        return runCatching { http.get<HealthResponse>("/health/ready") }
    }
}
