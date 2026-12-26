package com.watch.app.core.contracts

import kotlinx.serialization.Serializable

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
)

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
