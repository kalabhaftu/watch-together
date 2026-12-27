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
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

sealed interface ViewerState {
    data object Loading : ViewerState
    data object SignedOut : ViewerState
    data class SignedIn(
        val user: PublicUser,
        val settings: AccountSettings? = null,
    ) : ViewerState
    data class Unavailable(val message: String) : ViewerState
}

class AuthRepository(
    private val http: WatchHttpClient,
) {
    private val _viewer = MutableStateFlow<ViewerState>(ViewerState.Loading)
    val viewer: StateFlow<ViewerState> = _viewer.asStateFlow()

    val currentUser: PublicUser?
        get() = (_viewer.value as? ViewerState.SignedIn)?.user

    suspend fun refreshViewer(): ViewerState {
        val user = try {
            http.get<UserResponse>("/auth/me").user
        } catch (e: ApiException) {
            val next = if (e.status == 401) ViewerState.SignedOut else ViewerState.Unavailable(e.message)
            _viewer.value = next
            return next
        } catch (_: IllegalArgumentException) {
            val next = ViewerState.Unavailable("The server returned an invalid account response.")
            _viewer.value = next
            return next
        }
        // Show the signed-in app as soon as the session is confirmed.
        _viewer.value = ViewerState.SignedIn(user)
        val settings = try {
            http.get<AccountSettingsResponse>("/auth/settings").settings
        } catch (_: ApiException) {
            null
        } catch (_: IllegalArgumentException) {
            null
        }
        val current = _viewer.value
        if (settings != null && current is ViewerState.SignedIn && current.user.id == user.id) {
            _viewer.value = current.copy(settings = settings)
        }
        return _viewer.value
    }

    suspend fun startGuestAccount(): PublicUser {
        val res: UserResponse = http.postEmpty("/auth/guest")
        _viewer.value = ViewerState.SignedIn(res.user, AccountSettings())
        return res.user
    }

    suspend fun login(email: String, password: String): PublicUser {
        val res: UserResponse = http.postJson("/auth/login", LoginRequest(email = email, password = password))
        val settings = runCatching { http.get<AccountSettingsResponse>("/auth/settings").settings }.getOrNull()
        _viewer.value = ViewerState.SignedIn(res.user, settings)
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
        val settings = runCatching { http.get<AccountSettingsResponse>("/auth/settings").settings }.getOrNull()
        _viewer.value = ViewerState.SignedIn(res.user, settings)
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
        http.postNoContent("/auth/logout")
        http.cookieJar.clearAll()
        _viewer.value = ViewerState.SignedOut
    }

    fun markSignedOutLocal() {
        http.cookieJar.clearAll()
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
