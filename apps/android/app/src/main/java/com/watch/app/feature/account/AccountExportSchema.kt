package com.watch.app.feature.account

import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject

private val direction = exportEnum("sent", "received")
private val timestampOrNull = exportNullable(exportDate)
private val idOrNull = exportNullable(exportUuid)
private val positive = exportNumber(1)
private val text = exportString()
private val reportReasons = exportEnum("spam", "harassment", "inappropriate", "other")
private val reactionEmoji = exportEnum("👍", "❤️", "😂", "🎉", "😮", "👀")
private val activityType = exportEnum(
    "room_created", "member_joined", "member_left", "member_removed", "member_banned", "member_unbanned",
    "room_details_updated", "targeted_invite_created", "invite_created", "invite_revoked", "room_locked",
    "room_unlocked", "capacity_changed", "ownership_transferred", "password_set", "password_changed", "password_removed",
)

private val profile = exportRecord(
    "username" to exportString(24), "displayName" to exportString(50),
    "bio" to exportNullable(text), "showPresenceToFriends" to exportBoolean,
    "customStatus" to exportNullable(text),
    "dataSaverMode" to exportEnum("auto", "high", "balanced", "data-saver", "extreme", "audio-only"),
    "createdAt" to exportDate, "updatedAt" to exportDate,
)
private val account = exportRecord(
    "id" to exportUuid, "email" to exportString(320), "emailVerifiedAt" to timestampOrNull,
    "createdAt" to exportDate, "updatedAt" to exportDate, "profile" to profile,
)
private val session = exportRecord(
    "createdAt" to exportDate, "lastSeenAt" to exportDate, "expiresAt" to exportDate, "revokedAt" to timestampOrNull,
)
private val relationship = exportRecord("counterpartUserId" to exportUuid, "createdAt" to exportDate)
private fun directedRelationship(kind: ExportRule) = exportRecord(
    "direction" to kind, "counterpartUserId" to exportUuid, "createdAt" to exportDate,
)
private val directMessage = exportWhere(exportRecord(
    "conversationId" to exportUuid, "sequence" to positive, "content" to exportString(2_000),
    "createdAt" to exportDate, "editedAt" to timestampOrNull, "deletedAt" to timestampOrNull,
    "replyToMessageId" to idOrNull,
)) { it.exportText("content")!!.let { content -> if (it["deletedAt"] == JsonNull) content.isNotBlank() else content.isEmpty() } }
private val membership = exportRecord(
    "roomId" to exportUuid, "role" to exportEnum("owner", "member"), "isFavorite" to exportBoolean, "joinedAt" to exportDate,
)
private val roomMessage = exportRecord(
    "id" to exportUuid, "roomId" to exportUuid, "sequence" to positive, "content" to exportString(2_000),
    "createdAt" to exportDate, "replyToMessageId" to idOrNull,
)
private val roomReaction = exportRecord(
    "messageId" to exportUuid, "roomId" to exportUuid, "emoji" to exportString(8), "createdAt" to exportDate,
)
private val roomActivity = exportRecord(
    "roomId" to exportUuid, "sequence" to positive, "type" to activityType,
    "relation" to exportEnum("actor", "subject"), "createdAt" to exportDate,
)
private val invitation = exportRecord(
    "direction" to direction, "roomId" to exportUuid, "counterpartUserId" to exportUuid,
    "status" to exportEnum("pending", "accepted", "declined", "expired", "revoked"),
    "createdAt" to exportDate, "expiresAt" to exportDate, "resolvedAt" to timestampOrNull,
)
private val watchlistItem = exportRecord(
    "id" to exportUuid, "title" to exportString(120), "sourceUrl" to exportString(8_192), "addedAt" to exportDate,
)
private val libraryItem = exportRecord(
    "id" to exportUuid, "fileName" to exportString(180, 1), "fileSizeBytes" to exportNumber(1, 2_147_483_648),
    "sha256" to { it is kotlinx.serialization.json.JsonPrimitive && it.isString && Regex("[0-9a-f]{64}").matches(it.content) },
    "createdAt" to exportDate,
)
private val historyItem = exportRecord(
    "id" to exportUuid, "title" to exportString(120), "sourceUrl" to exportString(8_192),
    "positionMs" to exportNumber(), "durationMs" to exportNumber(), "lastWatchedAt" to exportDate,
)
private val preferences = exportRecord(
    "friendRequestsEnabled" to exportBoolean, "directMessagesEnabled" to exportBoolean,
    "roomMentionsEnabled" to exportBoolean, "roomInvitationsEnabled" to exportBoolean, "updatedAt" to exportDate,
)
private val notification = exportRecord(
    "kind" to exportEnum("friend_request", "direct_message", "room_mention", "room_invitation", "screening_reminder", "missed_call"),
    "resourceId" to exportUuid, "actorUserId" to idOrNull, "unreadCount" to exportNumber(),
    "createdAt" to exportDate, "updatedAt" to exportDate, "readAt" to timestampOrNull,
)

private val exportV7 = exportRecord(
    "formatVersion" to exportNumber(7, 7), "exportedAt" to exportDate, "account" to account,
    "sessions" to exportList(session),
    "social" to exportRecord(
        "friendRequests" to exportList(directedRelationship(direction)), "friendships" to exportList(relationship),
        "blocks" to exportList(directedRelationship(exportEnum("blocked", "blocked-by"))),
        "directMessages" to exportList(directMessage), "directMessageReactions" to exportList(exportDirectReaction, exportKey("messageId", "emoji")),
        "directCalls" to exportList(exportDirectCall, exportKey("id")),
    ),
    "rooms" to exportRecord(
        "memberships" to exportList(membership), "authoredMessages" to exportList(roomMessage),
        "reactions" to exportList(roomReaction), "activity" to exportList(roomActivity),
        "targetedInvitations" to exportList(invitation), "messageReports" to exportList(exportMessageReport, exportKey("id")),
        "reportEscalations" to exportList(exportEscalation, exportKey("reportId", "role")),
    ),
    "personal" to exportRecord(
        "watchlist" to exportList(watchlistItem), "mediaLibrary" to exportList(libraryItem), "watchHistory" to exportList(historyItem),
    ),
    "screenings" to exportList(exportScreening, exportKey("id")),
    "notifications" to exportRecord("preferences" to exportNullable(preferences), "records" to exportList(notification)),
)

internal fun isValidAccountExportV7(value: kotlinx.serialization.json.JsonElement): Boolean {
    if (!exportV7(value) || value !is JsonObject) return false
    fun count(group: String, vararg keys: String): Int {
        val obj = value[group] as JsonObject
        return keys.sumOf { (obj[it] as kotlinx.serialization.json.JsonArray).size }
    }
    val count = (value["sessions"] as kotlinx.serialization.json.JsonArray).size +
        (value["screenings"] as kotlinx.serialization.json.JsonArray).size +
        count("social", "friendRequests", "friendships", "blocks", "directMessages", "directMessageReactions", "directCalls") +
        count("rooms", "memberships", "authoredMessages", "reactions", "activity", "targetedInvitations", "messageReports", "reportEscalations") +
        count("personal", "watchlist", "mediaLibrary", "watchHistory") + count("notifications", "records")
    return count <= 10_000
}
