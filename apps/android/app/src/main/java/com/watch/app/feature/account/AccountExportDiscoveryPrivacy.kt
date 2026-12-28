package com.watch.app.feature.account

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Validate v10 discovery privacy and reuse the complete v9 export validation. */
internal fun isValidAccountExportV10(value: JsonElement): Boolean {
    val document = value as? JsonObject ?: return false
    if (document["formatVersion"] != JsonPrimitive(10)) return false
    val account = document["account"] as? JsonObject ?: return false
    val profile = account["profile"] as? JsonObject ?: return false
    val findable = profile["findableByUsername"] ?: return false
    if (!exportBoolean(findable)) return false
    val previousAccount = JsonObject(account + ("profile" to JsonObject(profile - "findableByUsername")))
    val previous = JsonObject(document + mapOf("formatVersion" to JsonPrimitive(9), "account" to previousAccount))
    return isValidAccountExportV9(previous)
}
