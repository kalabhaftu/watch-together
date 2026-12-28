package com.watch.app.feature.rooms

import android.net.Uri
import com.watch.app.core.contracts.AcceptTargetedInviteRequest
import com.watch.app.core.contracts.AddWatchlistItemRequest
import com.watch.app.core.contracts.ChatClearResponse
import com.watch.app.core.contracts.CreateRoomRequest
import com.watch.app.core.contracts.CreateScreeningRequest
import com.watch.app.core.contracts.CreateTargetedInviteRequest
import com.watch.app.core.contracts.ExternalQueueSource
import com.watch.app.core.contracts.RoomActiveInvitesResponse
import com.watch.app.core.contracts.RoomActivityResponse
import com.watch.app.core.contracts.RoomBanListResponse
import com.watch.app.core.contracts.RoomChatPermissions
import com.watch.app.core.contracts.RoomDetailsResponse
import com.watch.app.core.contracts.RoomInvite
import com.watch.app.core.contracts.RoomInviteCreateRequest
import com.watch.app.core.contracts.RoomInviteResponse
import com.watch.app.core.contracts.RoomJoinPermissions
import com.watch.app.core.contracts.UpdateRoomJoinPermissionsRequest
import com.watch.app.core.contracts.readRoomJoinPermissions
import com.watch.app.core.contracts.RoomListResponse
import com.watch.app.core.contracts.RoomMessageReportDecisionRequest
import com.watch.app.core.contracts.RoomMessageReportsResponse
import com.watch.app.core.contracts.RoomPlaybackPermissions
import com.watch.app.core.contracts.RoomPresenceResponse
import com.watch.app.core.contracts.RoomResponse
import com.watch.app.core.contracts.RoomScreening
import com.watch.app.core.contracts.RoomScreeningsResponse
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.contracts.RoomWatchlistResponse
import com.watch.app.core.contracts.ScreeningRsvpRequest
import com.watch.app.core.contracts.TargetedInvitation
import com.watch.app.core.contracts.TargetedInvitationListResponse
import com.watch.app.core.contracts.UpdateRoomChatPermissionsRequest
import com.watch.app.core.contracts.UpdateRoomPlaybackPermissionsRequest
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.library.WatchlistRevalidationCache
import com.watch.app.feature.library.mutateWatchlist
import com.watch.app.feature.library.readConditionalWatchlist
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@Serializable private data class RoomFavoritePatch(val favorite: Boolean)
@Serializable private data class RoomMetadataPatch(val name: String, val description: String)
@Serializable private data class RoomLockPatch(val locked: Boolean)
@Serializable private data class RoomCapacityPatch(val maxMembers: Int)
@Serializable private data class RoomOwnerPatch(val userId: String)
@Serializable private data class PresenceHeartbeatBody(
    val roomId: String? = null,
    val clientId: String? = null,
    val leave: Boolean? = null,
)
@Serializable private data class EscalateBody(val note: String)

class RoomsRepository(private val http: WatchHttpClient) {
    suspend fun listRooms(): List<RoomSummary> = http.get<RoomListResponse>("/rooms").rooms

    suspend fun createRoom(
        name: String,
        initialSourceUrl: String? = null,
        initialSourceTitle: String? = null,
        temporary: Boolean = false,
    ): RoomSummary {
        val source = initialSourceUrl?.trim()?.takeIf { it.isNotEmpty() }?.let {
            ExternalQueueSource(sourceUrl = it, title = initialSourceTitle?.trim()?.takeIf { t -> t.isNotEmpty() })
        }
        return http.postJson<CreateRoomRequest, RoomResponse>(
            "/rooms", CreateRoomRequest(name.trim(), source, true.takeIf { temporary }),
        ).room
    }

    suspend fun toggleFavorite(roomId: String, favorite: Boolean): RoomSummary =
        http.patchJson<RoomFavoritePatch, RoomResponse>("/rooms/$roomId/favorite", RoomFavoritePatch(favorite)).room

    suspend fun getRoomDetails(roomId: String): RoomDetailsResponse = http.get("/rooms/$roomId")

    suspend fun leaveRoom(roomId: String) = http.postNoContent("/rooms/$roomId/leave")

    suspend fun getRoomPresence(roomId: String): RoomPresenceResponse = http.get("/rooms/$roomId/presence")

    suspend fun sendPresenceHeartbeat(roomId: String?, clientId: String, leave: Boolean = false) {
        http.postJson<PresenceHeartbeatBody, Unit>(
            "/presence/heartbeat",
            PresenceHeartbeatBody(roomId = roomId, clientId = clientId, leave = if (leave) true else null),
        )
    }

    suspend fun listTargetedInvitations(): List<TargetedInvitation> =
        http.get<TargetedInvitationListResponse>("/room-invitations").invitations

    suspend fun createTargetedInvitation(roomId: String, friendId: String) {
        http.postJson<CreateTargetedInviteRequest, Unit>(
            "/room-invitations",
            CreateTargetedInviteRequest(roomId = roomId, recipientId = friendId),
        )
    }

    suspend fun acceptTargetedInvitation(invitationId: String, password: String? = null): RoomSummary =
        http.postJson<AcceptTargetedInviteRequest, RoomResponse>(
            "/room-invitations/$invitationId/accept",
            AcceptTargetedInviteRequest(password = password),
        ).room

    suspend fun declineTargetedInvitation(invitationId: String) =
        http.postNoContent("/room-invitations/$invitationId/decline")

    suspend fun createInviteLink(roomId: String, expiresInMinutes: Int, maxUses: Int, allowGuests: Boolean): RoomInvite =
        http.postJson<RoomInviteCreateRequest, RoomInviteResponse>(
            "/rooms/$roomId/invites",
            RoomInviteCreateRequest(expiresInMinutes = expiresInMinutes, maxUses = maxUses, allowGuests = allowGuests),
        ).invite

    suspend fun listActiveInvites(roomId: String): List<RoomInvite> =
        http.get<RoomActiveInvitesResponse>("/rooms/$roomId/invites/details").invites

    suspend fun revokeInvite(roomId: String, inviteId: String) =
        http.deleteNoContent("/rooms/$roomId/invites/$inviteId")

    suspend fun updateMetadata(roomId: String, name: String, description: String): RoomSummary =
        http.patchJson<RoomMetadataPatch, RoomResponse>("/rooms/$roomId/metadata", RoomMetadataPatch(name, description)).room

    suspend fun setLocked(roomId: String, locked: Boolean) {
        http.patchJson<RoomLockPatch, Unit>("/rooms/$roomId/lock", RoomLockPatch(locked))
    }

    suspend fun setCapacity(roomId: String, maxMembers: Int) {
        http.patchJson<RoomCapacityPatch, Unit>("/rooms/$roomId/capacity", RoomCapacityPatch(maxMembers))
    }

    suspend fun setPassword(roomId: String, password: String?) {
        http.patchJson<kotlinx.serialization.json.JsonObject, Unit>(
            "/rooms/$roomId/password",
            buildJsonObject { put("password", password?.let(::JsonPrimitive) ?: JsonNull) },
        )
    }

    suspend fun transferOwnership(roomId: String, targetUserId: String): RoomSummary =
        http.patchJson<RoomOwnerPatch, RoomResponse>("/rooms/$roomId/owner", RoomOwnerPatch(targetUserId)).room

    suspend fun removeMember(roomId: String, memberId: String) =
        http.deleteNoContent("/rooms/$roomId/members/$memberId")

    suspend fun listBans(roomId: String, cursor: String? = null): RoomBanListResponse {
        val qs = if (cursor != null) "?cursor=${Uri.encode(cursor)}" else ""
        return http.get("/rooms/$roomId/bans$qs")
    }

    suspend fun banMember(roomId: String, userId: String) = http.postNoContent("/rooms/$roomId/bans/$userId")

    suspend fun unbanMember(roomId: String, userId: String) = http.deleteNoContent("/rooms/$roomId/bans/$userId")

    suspend fun listActivity(roomId: String, cursor: String? = null): RoomActivityResponse {
        val qs = if (cursor != null) "?cursor=${Uri.encode(cursor)}" else ""
        return http.get("/rooms/$roomId/activity$qs")
    }

    suspend fun getPlaybackPermissions(roomId: String): RoomPlaybackPermissions =
        http.get("/rooms/$roomId/playback-permissions")

    suspend fun setPlaybackPermissions(roomId: String, memberPlaybackEnabled: Boolean): RoomPlaybackPermissions =
        http.putJson<UpdateRoomPlaybackPermissionsRequest, RoomPlaybackPermissions>(
            "/rooms/$roomId/playback-permissions",
            UpdateRoomPlaybackPermissionsRequest(memberPlaybackEnabled),
        )

    suspend fun getChatPermissions(roomId: String): RoomChatPermissions =
        http.get("/rooms/$roomId/chat-permissions")

    suspend fun getJoinPermissions(roomId: String): RoomJoinPermissions =
        readRoomJoinPermissions(http.get<JsonObject>("/rooms/$roomId/join-permissions"))

    suspend fun setJoinPermissions(roomId: String, friendsOnly: Boolean): RoomJoinPermissions =
        readRoomJoinPermissions(http.putJson<UpdateRoomJoinPermissionsRequest, JsonObject>(
            "/rooms/$roomId/join-permissions", UpdateRoomJoinPermissionsRequest(friendsOnly),
        ))

    suspend fun setChatPermissions(roomId: String, chatEnabled: Boolean): RoomChatPermissions =
        http.putJson<UpdateRoomChatPermissionsRequest, RoomChatPermissions>(
            "/rooms/$roomId/chat-permissions",
            UpdateRoomChatPermissionsRequest(chatEnabled),
        )

    suspend fun clearChat(roomId: String, username: String?): ChatClearResponse =
        http.postJson(
            "/rooms/$roomId/chat-clear",
            buildJsonObject { put("username", username?.let(::JsonPrimitive) ?: JsonNull) },
        )

    suspend fun listReports(roomId: String, cursor: String? = null): RoomMessageReportsResponse {
        val qs = if (cursor != null) "?cursor=${Uri.encode(cursor)}" else ""
        return http.get("/rooms/$roomId/message-reports$qs")
    }

    suspend fun reviewReport(roomId: String, reportId: String, status: String) {
        http.patchJson<RoomMessageReportDecisionRequest, Unit>(
            "/rooms/$roomId/message-reports/$reportId",
            RoomMessageReportDecisionRequest(status),
        )
    }

    suspend fun escalateReport(roomId: String, reportId: String, note: String) {
        http.postJson<EscalateBody, Unit>("/rooms/$roomId/message-reports/$reportId/escalate", EscalateBody(note))
    }

    internal suspend fun listRoomWatchlist(
        roomId: String, cache: WatchlistRevalidationCache<RoomWatchlistResponse>? = null,
    ): RoomWatchlistResponse = readConditionalWatchlist(http, "/rooms/$roomId/watchlist", cache) { response ->
        response.items.size <= 100 && response.items.all { it.roomId.equals(roomId, ignoreCase = true) }
    }

    suspend fun addRoomWatchlistItem(roomId: String, sourceUrl: String, title: String) {
        mutateWatchlist { http.postJson<AddWatchlistItemRequest, Unit>(
            "/rooms/$roomId/watchlist",
            AddWatchlistItemRequest(sourceUrl, title),
        ) }
    }

    suspend fun removeRoomWatchlistItem(roomId: String, itemId: String) =
        mutateWatchlist { http.deleteNoContent("/rooms/$roomId/watchlist/$itemId") }

    suspend fun listScreenings(roomId: String): List<RoomScreening> =
        http.get<RoomScreeningsResponse>("/rooms/$roomId/screenings").screenings

    suspend fun createScreening(roomId: String, title: String, startsAtIso: String) {
        http.postJson<CreateScreeningRequest, Unit>(
            "/rooms/$roomId/screenings",
            CreateScreeningRequest(title = title, startsAt = startsAtIso),
        )
    }

    suspend fun rsvpScreening(roomId: String, screeningId: String, response: String) {
        http.putJson<ScreeningRsvpRequest, Unit>(
            "/rooms/$roomId/screenings/$screeningId/rsvp",
            ScreeningRsvpRequest(response),
        )
    }

    suspend fun cancelScreening(roomId: String, screeningId: String) =
        http.deleteNoContent("/rooms/$roomId/screenings/$screeningId")
}
