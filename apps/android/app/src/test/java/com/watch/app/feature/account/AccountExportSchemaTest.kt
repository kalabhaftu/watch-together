package com.watch.app.feature.account

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AccountExportSchemaTest {
    private val date = "2026-01-01T00:00:00.000Z"
    private val id = "123e4567-e89b-42d3-a456-426614174000"
    private val valid = Json.parseToJsonElement("""
        {
          "formatVersion":7,"exportedAt":"$date",
          "account":{"id":"$id","email":"guest@example.com","emailVerifiedAt":null,
            "createdAt":"$date","updatedAt":"$date",
            "profile":{"username":"guest","displayName":"Guest","bio":null,"showPresenceToFriends":true,
              "customStatus":null,"dataSaverMode":"auto","createdAt":"$date","updatedAt":"$date"}},
          "sessions":[],
          "social":{"friendRequests":[],"friendships":[],"blocks":[],"directMessages":[],
            "directMessageReactions":[],"directCalls":[]},
          "rooms":{"memberships":[],"authoredMessages":[],"reactions":[],"activity":[],
            "targetedInvitations":[],"messageReports":[],"reportEscalations":[]},
          "personal":{"watchlist":[],"mediaLibrary":[],"watchHistory":[]},
          "screenings":[],"notifications":{"preferences":null,"records":[]}
        }
    """.trimIndent()) as JsonObject

    @Test fun acceptsCompleteV7AndRejectsMalformedDocuments() {
        assertTrue(isValidAccountExportV7(valid))
        assertFalse(isValidAccountExportV7(JsonObject(valid - "screenings")))
        assertFalse(isValidAccountExportV7(JsonObject(valid + ("formatVersion" to JsonPrimitive(6)))))
        assertFalse(isValidAccountExportV7(JsonObject(valid + ("exportedAt" to JsonPrimitive("2026-02-30T00:00:00.000Z")))))
        assertFalse(isValidAccountExportV7(JsonObject(valid + ("unexpected" to JsonPrimitive(true)))))
    }
}
