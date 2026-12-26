package com.watch.app.core.contracts

import kotlinx.serialization.Serializable

@Serializable
data class PublicFriendProfile(
    val id: String,
    val username: String,
    val displayName: String,
)

@Serializable
data class FriendPresence(
    val status: String = "offline",
    val lastSeenAt: String? = null,
)

@Serializable
data class Friend(
    val id: String,
    val username: String,
    val displayName: String,
    val createdAt: String,
    val statusText: String? = null,
    val presence: FriendPresence,
)

@Serializable
data class FriendRequest(
    val id: String,
    val createdAt: String,
    val user: PublicFriendProfile,
)

@Serializable
data class FriendBookResponse(
    val friends: List<Friend>,
    val incomingRequests: List<FriendRequest>,
    val outgoingRequests: List<FriendRequest>,
)

@Serializable
data class FriendSearchResponse(
    val users: List<PublicFriendProfile>,
)

@Serializable
data class SendFriendRequestBody(
    val username: String,
)

@Serializable
data class BlockedAccount(
    val id: String,
    val username: String,
    val displayName: String,
    val blockedAt: String,
)

@Serializable
data class BlocksResponse(
    val blocks: List<BlockedAccount>,
)

@Serializable
data class BlockUserRequest(
    val userId: String,
)
