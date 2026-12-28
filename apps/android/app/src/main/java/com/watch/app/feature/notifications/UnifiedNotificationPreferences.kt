package com.watch.app.feature.notifications

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

data class ApiNotificationPreferences(
    val friendRequests: Boolean,
    val directMessages: Boolean,
    val roomMentions: Boolean,
    val roomInvitations: Boolean,
    val mediaProcessing: Boolean,
    val accountSecurity: Boolean,
)

data class ApiNotificationPreferencesPatch(
    val friendRequests: Boolean? = null,
    val directMessages: Boolean? = null,
    val roomMentions: Boolean? = null,
    val roomInvitations: Boolean? = null,
    val mediaProcessing: Boolean? = null,
    val accountSecurity: Boolean? = null,
) {
    internal fun toJson(): JsonObject = buildJsonObject {
        friendRequests?.let { put("friendRequests", it) }
        directMessages?.let { put("directMessages", it) }
        roomMentions?.let { put("roomMentions", it) }
        roomInvitations?.let { put("roomInvitations", it) }
        mediaProcessing?.let { put("mediaProcessing", it) }
        accountSecurity?.let { put("accountSecurity", it) }
    }.also { require(it.isNotEmpty()) { "Choose at least one notification preference." } }
}

internal fun readUnifiedNotificationPreferences(value: JsonElement): ApiNotificationPreferences {
    val response = value as? JsonObject
    require(response != null && response.keys == setOf("preferences")) { "Invalid notification preferences response." }
    val preferences = response["preferences"] as? JsonObject
    val keys = setOf("friendRequests", "directMessages", "roomMentions", "roomInvitations", "mediaProcessing", "accountSecurity")
    require(preferences != null && preferences.keys == keys) { "Invalid notification preferences response." }
    fun boolean(key: String): Boolean {
        val primitive = preferences[key] as? JsonPrimitive
        return primitive?.takeUnless { it.isString }?.booleanOrNull
            ?: throw IllegalArgumentException("Invalid notification preferences response.")
    }
    return ApiNotificationPreferences(
        friendRequests = boolean("friendRequests"),
        directMessages = boolean("directMessages"),
        roomMentions = boolean("roomMentions"),
        roomInvitations = boolean("roomInvitations"),
        mediaProcessing = boolean("mediaProcessing"),
        accountSecurity = boolean("accountSecurity"),
    )
}
