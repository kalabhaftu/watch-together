package com.watch.app.feature.account

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Validate v9 security notifications using the complete v8 schema for unchanged fields. */
internal fun isValidAccountExportV9(value: JsonElement): Boolean {
    val document = value as? JsonObject ?: return false
    if (document["formatVersion"] != JsonPrimitive(9)) return false
    val notifications = document["notifications"] as? JsonObject ?: return false
    if (notifications.keys != setOf("preferences", "records", "mediaProcessingEnabled", "accountSecurityEnabled") ||
        !exportBoolean(notifications.getValue("accountSecurityEnabled"))) return false
    val records = notifications["records"] as? JsonArray ?: return false
    val previousRecords = JsonArray(records.map { item ->
        val record = item as? JsonObject
        val kind = record?.get("kind")
        if (record != null && (kind == JsonPrimitive("account_password_changed") || kind == JsonPrimitive("account_email_changed"))) {
            JsonObject(record + ("kind" to JsonPrimitive("direct_message")))
        } else item
    })
    val previousNotifications = JsonObject((notifications - "accountSecurityEnabled") + ("records" to previousRecords))
    val previous = JsonObject(document + mapOf("formatVersion" to JsonPrimitive(8), "notifications" to previousNotifications))
    return isValidAccountExportV8(previous)
}
