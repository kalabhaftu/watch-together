package com.watch.app.core.contracts

import kotlinx.serialization.Serializable

@Serializable
data class PublicUserProfile(
    val username: String,
    val displayName: String,
    val bio: String? = null,
)

@Serializable
data class PublicUser(
    val id: String,
    val email: String = "",
    val emailVerifiedAt: String? = null,
    val isGuest: Boolean = false,
    val profile: PublicUserProfile,
)

@Serializable
data class UserResponse(
    val user: PublicUser,
)

@Serializable
data class AccountSettings(
    val showPresenceToFriends: Boolean = true,
    val customStatus: String? = null,
    val dataSaverMode: String = "auto",
    val youtubeControlsMode: String = "watch",
)

@Serializable
data class AccountSettingsResponse(
    val settings: AccountSettings,
)

@Serializable
data class AccountSettingsPatch(
    val showPresenceToFriends: Boolean? = null,
    val customStatus: String? = null,
    val dataSaverMode: String? = null,
    val youtubeControlsMode: String? = null,
)

@Serializable
data class ProfilePatchRequest(
    val username: String? = null,
    val displayName: String? = null,
    val bio: String? = null,
)

@Serializable
data class LoginRequest(
    val email: String,
    val password: String,
)

@Serializable
data class RegisterRequest(
    val email: String,
    val username: String,
    val displayName: String,
    val password: String,
)

@Serializable
data class RegisterResponse(
    val message: String = "",
    val developmentVerificationLink: String? = null,
    val developmentVerificationToken: String? = null,
)

@Serializable
data class EmailOnlyRequest(
    val email: String,
)

@Serializable
data class GenericMessageResponse(
    val message: String = "",
    val developmentResetLink: String? = null,
    val developmentVerificationLink: String? = null,
)

@Serializable
data class ResetPasswordRequest(
    val token: String,
    val password: String,
)

@Serializable
data class VerifyEmailRequest(
    val token: String,
)

@Serializable
data class GuestUpgradeRequest(
    val email: String,
    val password: String,
)

@Serializable
data class GuestClearRequest(
    val accountId: String,
)

@Serializable
data class AccountSession(
    val id: String,
    val createdAt: String,
    val expiresAt: String,
    val isCurrent: Boolean = false,
)

@Serializable
data class AccountSessionsResponse(
    val sessions: List<AccountSession>,
    val hasMore: Boolean = false,
)

@Serializable
data class RevokeSessionByIdRequest(
    val sessionId: String,
)

@Serializable
data class RevokeOtherSessionsRequest(
    val revokeOtherSessions: Boolean = true,
)

@Serializable
data class EmailChangeRequest(
    val newEmail: String,
    val currentPassword: String,
)

@Serializable
data class EmailChangeConfirmRequest(
    val token: String,
)

@Serializable
data class AccountDeletionRequest(
    val currentPassword: String,
    val confirmation: String = "DELETE",
)

@Serializable
data class HealthResponse(
    val status: String = "unknown",
)
