package com.watch.app.feature.account

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Validate v8 additions, then reuse the complete v7 validation for unchanged records. */
internal fun isValidAccountExportV8(value: JsonElement): Boolean {
    val document = value as? JsonObject ?: return false
    if (document["formatVersion"] != JsonPrimitive(8)) return false
    val notifications = document["notifications"] as? JsonObject ?: return false
    if (notifications.keys != setOf("preferences", "records", "mediaProcessingEnabled") ||
        !exportBoolean(notifications.getValue("mediaProcessingEnabled"))) return false
    val records = notifications["records"] as? JsonArray ?: return false
    val previousRecords = JsonArray(records.map { item ->
        val record = item as? JsonObject
        if (record?.get("kind") == JsonPrimitive("media_processing_complete")) {
            JsonObject(record + ("kind" to JsonPrimitive("direct_message")))
        } else item
    })
    val previousNotifications = JsonObject((notifications - "mediaProcessingEnabled") + ("records" to previousRecords))
    val previous = JsonObject(document + mapOf("formatVersion" to JsonPrimitive(7), "notifications" to previousNotifications))
    return isValidAccountExportV7(previous)
}
