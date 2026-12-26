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

@Serializable
data class AdminOverview(
    val roomCount: Long = 0,
    val runningBrowserSessions: Long = 0,
    val storedMediaBytes: Long = 0,
)

@Serializable
data class EscalatedReport(
    val id: String,
    val roomId: String,
    val messageId: String,
    val reason: String,
    val ownerNote: String = "",
    val status: String = "pending",
    val createdAt: String,
)

@Serializable
data class EscalatedReportsResponse(
    val escalations: List<EscalatedReport> = emptyList(),
)

@Serializable
data class EscalationDecisionRequest(
    val decision: String,
    val note: String? = null,
)
