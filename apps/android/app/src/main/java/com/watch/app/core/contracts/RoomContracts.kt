package com.watch.app.core.contracts

import kotlinx.serialization.Serializable

@Serializable
data class RoomSummary(
    val id: String,
    val name: String,
    val ownerId: String,
    val createdAt: String,
    val memberCount: Int,
    val maxMembers: Int,
    val passwordProtected: Boolean = false,
    val isFavorite: Boolean = false,
    val role: String,
    val coverRevision: Int? = null,
    val isModerator: Boolean = false,
    val unreadCount: Int = 0,
)

@Serializable
data class RoomListResponse(
    val rooms: List<RoomSummary>,
)

@Serializable
data class RoomResponse(
    val room: RoomSummary,
)

@Serializable
data class RoomDetailModel(
    val id: String,
    val name: String,
    val description: String = "",
    val ownerId: String,
    val createdAt: String,
    val memberCount: Int,
    val maxMembers: Int,
    val passwordProtected: Boolean = false,
    val isFavorite: Boolean = false,
    val locked: Boolean = false,
    val role: String,
    val members: List<RoomMember>,
    val coverRevision: Int? = null,
    val isModerator: Boolean = false,
)

@Serializable
data class RoomMember(
    val userId: String,
    val username: String,
    val displayName: String,
    val role: String,
    val joinedAt: String,
    val isModerator: Boolean = false,
)

@Serializable
data class RoomDetailsResponse(
    val room: RoomDetailModel,
) {
    val members: List<RoomMember> get() = room.members
}

@Serializable
data class ExternalQueueSource(
    val sourceUrl: String,
    val title: String? = null,
)

@Serializable
data class CreateRoomRequest(
    val name: String,
    val initialSource: ExternalQueueSource? = null,
    val temporary: Boolean? = null,
)

@Serializable
data class JoinRoomRequest(
    val token: String,
    val password: String? = null,
)

@Serializable
data class RoomPresenceStatus(
    val status: String,
    val lastSeenAt: String? = null,
)

@Serializable
data class RoomPresenceMember(
    val id: String,
    val username: String,
    val displayName: String,
    val statusText: String? = null,
    val inRoom: Boolean = false,
    val presenceHidden: Boolean = false,
    val presence: RoomPresenceStatus,
)

@Serializable
data class RoomPresenceResponse(
    val members: List<RoomPresenceMember>,
)

@Serializable
data class RoomInvite(
    val id: String,
    val createdAt: String? = null,
    val expiresAt: String,
    val maxUses: Int? = null,
    val uses: Int = 0,
    val inviteUrl: String = "",
    val allowGuests: Boolean = false,
)

@Serializable
data class RoomInviteCreateRequest(
    val expiresInMinutes: Int? = null,
    val maxUses: Int? = null,
    val allowGuests: Boolean = true,
)

@Serializable
data class RoomInviteResponse(
    val invite: RoomInvite,
)

@Serializable
data class RoomActiveInvitesResponse(
    val invites: List<RoomInvite>,
)

@Serializable
data class TargetedInvitation(
    val id: String,
    val roomId: String,
    val roomName: String,
    val roomLocked: Boolean = false,
    val passwordProtected: Boolean = false,
    val inviterDisplayName: String = "",
    val inviterUsername: String = "",
    val createdAt: String,
    val expiresAt: String,
)

@Serializable
data class TargetedInvitationListResponse(
    val invitations: List<TargetedInvitation>,
)

@Serializable
data class CreateTargetedInviteRequest(
    val roomId: String,
    val recipientId: String,
)

@Serializable
data class AcceptTargetedInviteRequest(
    val password: String? = null,
)

@Serializable
data class RoomBanEntry(
    val userId: String,
    val username: String,
    val displayName: String,
    val bannedAt: String,
    val reason: String? = null,
)

@Serializable
data class RoomBanListResponse(
    val bans: List<RoomBanEntry>,
    val nextCursor: String? = null,
)

@Serializable
data class RoomActivityPerson(
    val id: String,
    val username: String,
    val displayName: String,
)

@Serializable
data class RoomActivityEvent(
    val id: String,
    val type: String,
    val createdAt: String,
    val actor: RoomActivityPerson? = null,
    val subject: RoomActivityPerson? = null,
)

@Serializable
data class RoomActivityResponse(
    val events: List<RoomActivityEvent>,
    val nextCursor: String? = null,
)

@Serializable
data class RoomWatchlistItem(
    val id: String,
    val roomId: String,
    val sourceUrl: String,
    val title: String,
    val addedByUserId: String,
    val addedByDisplayName: String? = null,
    val addedAt: String,
)

@Serializable
data class RoomWatchlistResponse(
    val items: List<RoomWatchlistItem>,
)

@Serializable
data class AddWatchlistItemRequest(
    val sourceUrl: String,
    val title: String,
)

@Serializable
data class PersonalWatchlistItem(
    val id: String,
    val sourceUrl: String,
    val title: String,
    val addedAt: String,
)

@Serializable
data class PersonalWatchlistResponse(
    val items: List<PersonalWatchlistItem>,
)

@Serializable
data class RoomScreening(
    val id: String,
    val roomId: String,
    val title: String,
    val startsAt: String,
    val status: String = "scheduled",
    val rsvp: String? = null,
    val counts: Map<String, Int> = emptyMap(),
)

@Serializable
data class RoomScreeningsResponse(
    val screenings: List<RoomScreening>,
)

@Serializable
data class CreateScreeningRequest(
    val title: String,
    val startsAt: String,
)

@Serializable
data class ScreeningRsvpRequest(
    val response: String,
)

@Serializable
data class RoomPlaybackPermissions(
    val memberPlaybackEnabled: Boolean = false,
    val canControl: Boolean = false,
    val canManage: Boolean = false,
)

@Serializable
data class UpdateRoomPlaybackPermissionsRequest(
    val memberPlaybackEnabled: Boolean,
)

@Serializable
data class RoomChatPermissions(
    val chatEnabled: Boolean = true,
    val canSend: Boolean = true,
    val canManage: Boolean = false,
)

@Serializable
data class UpdateRoomChatPermissionsRequest(
    val chatEnabled: Boolean,
)

@Serializable
data class RoomCallParticipant(
    val userId: String,
    val displayName: String,
)

@Serializable
data class RoomCallState(
    val available: Boolean = false,
    val hostPresent: Boolean = false,
    val participants: List<RoomCallParticipant> = emptyList(),
)

@Serializable
data class RoomLiveKitSession(
    val serverUrl: String,
    val roomName: String,
    val token: String,
    val expiresAt: String,
)

@Serializable
data class GuestRoomJoinRequest(
    val token: String,
    val password: String? = null,
)

@Serializable
data class GuestRoomIdResponse(
    val roomId: String,
)

@Serializable
data class GuestRoomRef(
    val id: String,
    val name: String,
    val coverRevision: Int? = null,
)

@Serializable
data class GuestRoomViewResponse(
    val room: GuestRoomRef,
    val playback: PlaybackSnapshot? = null,
    val serverTime: String,
    val sourceUnavailable: Boolean = false,
    val canControlPlayback: Boolean = false,
    val youTubeVideoId: String? = null,
)
