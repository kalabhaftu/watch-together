package com.watch.app.feature.rooms

import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import java.time.Instant

@Serializable
internal data class ManagedInvitationRecipient(val id: String, val username: String, val displayName: String)

@Serializable
internal data class ManagedRoomInvitation(
    val id: String,
    val roomId: String,
    val recipient: ManagedInvitationRecipient,
    val createdAt: String,
    val expiresAt: String,
)

@Serializable
private data class ManagedInvitationResponse(val invitations: List<ManagedRoomInvitation>)

internal class ManagedRoomInvitations(private val http: WatchHttpClient) {
    suspend fun list(roomId: String): List<ManagedRoomInvitation> {
        require(uuid.matches(roomId))
        val invitations = http.get<ManagedInvitationResponse>("/rooms/$roomId/targeted-invitations").invitations
        check(invitations.size <= 50 && invitations.map { it.id.lowercase() }.distinct().size == invitations.size &&
            invitations.all {
                uuid.matches(it.id) && it.roomId.equals(roomId, true) && uuid.matches(it.recipient.id) &&
                    it.recipient.username.length in 1..64 && it.recipient.displayName.length in 1..120 &&
                    runCatching { Instant.parse(it.createdAt); Instant.parse(it.expiresAt) }.isSuccess
            }) { "Invalid invitation response." }
        return invitations
    }

    suspend fun revoke(roomId: String, invitationId: String) {
        require(uuid.matches(roomId) && uuid.matches(invitationId))
        http.deleteNoContent("/rooms/$roomId/targeted-invitations/$invitationId")
    }

    private companion object {
        val uuid = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
    }
}
