package com.watch.app.feature.account

import java.util.Locale
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private val strictUuid = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}")
private val screeningId: ExportRule = { it is JsonPrimitive && it.isString && strictUuid.matches(it.content) }
private val rsvp = exportEnum("going", "maybe", "declined")
private val control = Regex("[\\u0000-\\u001f\\u007f-\\u009f]")
private val noteControl = Regex("[\\u0000-\\u0009\\u000b-\\u001f\\u007f-\\u009f]")
private val normalizedNote: ExportRule = { value ->
    value is JsonPrimitive && value.isString && value.content.isNotBlank() &&
        value.content == value.content.replace("\r\n", "\n").trim() &&
        !noteControl.containsMatchIn(value.content) && value.content.toByteArray(Charsets.UTF_8).size <= 500
}

internal val exportScreening = exportWhere(exportRecord(
    "id" to screeningId, "roomId" to screeningId, "title" to exportString(min = 1),
    "startsAt" to exportDate, "status" to exportEnum("scheduled", "cancelled"), "rsvp" to exportNullable(rsvp),
    "ownedRoom" to exportBoolean,
)) { item ->
    val title = item.exportText("title")!!
    title == title.trim() && title.codePointCount(0, title.length) <= 120 && !control.containsMatchIn(title) &&
        (item["ownedRoom"] == JsonPrimitive(true) || item["rsvp"] != JsonNull)
}

internal val exportDirectReaction = exportRecord(
    "messageId" to exportUuid, "conversationId" to exportUuid,
    "emoji" to exportEnum("👍", "❤️", "😂", "🎉", "😮", "👀"), "createdAt" to exportDate,
)

internal val exportMessageReport = exportRecord(
    "id" to exportUuid, "roomId" to exportUuid, "messageId" to exportUuid,
    "reason" to exportEnum("spam", "harassment", "inappropriate", "other"),
    "details" to exportNullable(normalizedNote), "status" to exportEnum("open", "resolved", "dismissed"),
    "createdAt" to exportDate, "reviewedAt" to exportNullable(exportDate),
).let { rule ->
    exportWhere(rule) { item -> (item.exportText("status") == "open") == (item["reviewedAt"] == JsonNull) }
}

private val escalator = exportRecord(
    "reportId" to exportUuid, "role" to exportEnum("escalator"), "note" to normalizedNote, "createdAt" to exportDate,
)
private val reviewer = exportRecord(
    "reportId" to exportUuid, "role" to exportEnum("reviewer"),
    "status" to exportEnum("resolved", "dismissed"), "reviewedAt" to exportDate,
)
internal val exportEscalation: ExportRule = { escalator(it) || reviewer(it) }

internal val exportDirectCall = exportWhere(exportRecord(
    "id" to exportUuid, "conversationId" to exportUuid, "callerId" to exportUuid, "calleeId" to exportUuid,
    "kind" to exportEnum("audio", "video"), "status" to exportEnum("ringing", "active", "ended", "declined", "missed", "cancelled"),
    "createdAt" to exportDate, "acceptedAt" to exportNullable(exportDate),
    "endedAt" to exportNullable(exportDate), "expiresAt" to exportDate,
)) { item -> item.exportText("callerId")?.lowercase(Locale.ROOT) != item.exportText("calleeId")?.lowercase(Locale.ROOT) }
