package com.watch.app.core.contracts

import kotlinx.serialization.Serializable
import kotlinx.serialization.SerialName

@Serializable
data class SharedBrowserSession(
    val id: String,
    val roomId: String,
    val status: String,
    val controllerUserId: String? = null,
    val revision: Int,
    val startedAt: String? = null,
    val expiresAt: String,
)

@Serializable
data class SharedBrowserSessionResponse(
    val session: SharedBrowserSession? = null,
)

@Serializable
data class SharedBrowserStartRequest(
    val requestId: String,
    val screen: SharedBrowserScreenPreset? = null,
)

@Serializable
enum class SharedBrowserScreenPreset {
    @SerialName("960x540@15") LOW_BANDWIDTH,
    @SerialName("1280x720@30") HD,
    @SerialName("1920x1080@30") FULL_HD,
}

@Serializable
data class SharedBrowserControllerRequest(
    val targetUserId: String? = null,
    val expectedRevision: Int,
)

@Serializable
data class SharedBrowserJoinResponse(
    val gatewayPath: String,
    val expiresAt: String,
)
