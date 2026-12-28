package com.watch.app.feature.social

import com.watch.app.core.contracts.BlockUserRequest
import com.watch.app.core.contracts.BlockedAccount
import com.watch.app.core.contracts.FriendBookResponse
import com.watch.app.core.contracts.FriendRequest
import com.watch.app.core.contracts.FriendSearchResponse
import com.watch.app.core.contracts.PublicFriendProfile
import com.watch.app.core.contracts.RecentParticipantsResponse
import com.watch.app.core.contracts.SendFriendRequestBody
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import java.net.URLEncoder

@Serializable
private data class WireFriendRequestResponse(
    val request: FriendRequest,
)

@Serializable
private data class WireAcceptedFriendResponse(
    val friend: PublicFriendProfile,
)

@Serializable
private data class WireBlockedAccount(
    val userId: String,
    val username: String,
    val displayName: String,
    val blockedAt: String,
) {
    fun toContract(): BlockedAccount = BlockedAccount(
        id = userId,
        username = username,
        displayName = displayName,
        blockedAt = blockedAt,
    )
}

@Serializable
private data class WireBlocksResponse(
    val blocks: List<WireBlockedAccount>,
)

@Serializable
private data class WireBlockResponse(
    val block: WireBlockedAccount,
)

private val USERNAME_PATTERN = Regex("^[a-z0-9_]{3,24}$")

class FriendsRepository(private val http: WatchHttpClient) {
    suspend fun getFriendBook(): FriendBookResponse = http.get("/friends")

    suspend fun recentParticipants(): RecentParticipantsResponse =
        http.get<RecentParticipantsResponse>("/social/recent-participants").also {
            if (!it.isValid()) throw ApiException(502, "invalid_response", "Recent participants are unavailable.")
        }

    suspend fun searchByUsername(rawQuery: String): FriendSearchResponse {
        val normalized = normalizeUsernameQuery(rawQuery)
            ?: throw ApiException(
                status = 400,
                code = "invalid_username",
                message = "Enter an exact username (3–24 lowercase letters, numbers, or underscores).",
            )
        val encoded = URLEncoder.encode(normalized, "UTF-8")
        return http.get("/friends/search?q=$encoded")
    }

    suspend fun sendFriendRequest(username: String): FriendRequest {
        val normalized = normalizeUsernameQuery(username)
            ?: throw ApiException(
                status = 400,
                code = "invalid_username",
                message = "Enter a valid username (3–24 lowercase letters, numbers, or underscores).",
            )
        return http.postJson<SendFriendRequestBody, WireFriendRequestResponse>(
            "/friends/requests",
            SendFriendRequestBody(normalized),
        ).request
    }

    suspend fun acceptRequest(requestId: String): PublicFriendProfile =
        http.postEmpty<WireAcceptedFriendResponse>(
            "/friends/requests/${requestId.lowercase()}/accept",
        ).friend

    suspend fun deleteRequest(requestId: String) {
        http.deleteNoContent("/friends/requests/${requestId.lowercase()}")
    }

    suspend fun removeFriend(friendId: String) {
        http.deleteNoContent("/friends/${friendId.lowercase()}")
    }

    suspend fun listBlocks(): List<BlockedAccount> =
        http.get<WireBlocksResponse>("/blocks").blocks.map { it.toContract() }

    suspend fun blockUser(userId: String): BlockedAccount =
        http.postJson<BlockUserRequest, WireBlockResponse>(
            "/blocks",
            BlockUserRequest(userId.lowercase()),
        ).block.toContract()

    suspend fun unblockUser(userId: String) {
        http.deleteNoContent("/blocks/${userId.lowercase()}")
    }

    suspend fun photoUrlFor(userId: String): String =
        http.url("/profile-photos/${userId.lowercase()}")

    suspend fun photoBaseUrl(): String =
        http.url("/profile-photos").trimEnd('/')

    companion object {
        fun normalizeUsernameQuery(raw: String): String? {
            val normalized = raw.trim().removePrefix("@").lowercase()
            return normalized.takeIf { USERNAME_PATTERN.matches(it) }
        }
    }
}
