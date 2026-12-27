package com.watch.app.feature.account

import java.time.Instant
import java.time.format.DateTimeFormatterBuilder
import java.util.Locale
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.longOrNull

internal const val ACCOUNT_EXPORT_MAX_BYTES = 12 * 1024 * 1024
private const val MAX_COLLECTION = 1_000
internal typealias ExportRule = (JsonElement) -> Boolean

internal fun exportRecord(vararg fields: Pair<String, ExportRule>): ExportRule = { value ->
    value is JsonObject && value.keys == fields.map { it.first }.toSet() &&
        fields.all { (key, rule) -> value[key]?.let(rule) == true }
}

internal fun exportList(rule: ExportRule, unique: ((JsonObject) -> String?)? = null): ExportRule = { value ->
    value is JsonArray && value.size <= MAX_COLLECTION && value.all(rule) &&
        (unique == null || value.map { unique(it as JsonObject) }.let { keys ->
            keys.none { it == null } && keys.toSet().size == keys.size
        })
}

internal fun exportNullable(rule: ExportRule): ExportRule = { it == JsonNull || rule(it) }
internal fun exportWhere(rule: ExportRule, condition: (JsonObject) -> Boolean): ExportRule =
    { it is JsonObject && rule(it) && condition(it) }

internal fun exportString(max: Int = Int.MAX_VALUE, min: Int = 0): ExportRule = { value ->
    value is JsonPrimitive && value.isString && value.content.length in min..max
}

internal fun exportEnum(vararg choices: String): ExportRule = { value ->
    value is JsonPrimitive && value.isString && value.content in choices
}

internal fun exportNumber(min: Long = 0, max: Long = 9_007_199_254_740_991L): ExportRule = { value ->
    value is JsonPrimitive && !value.isString && value.longOrNull?.let { it in min..max } == true
}

internal val exportBoolean: ExportRule = {
    it is JsonPrimitive && !it.isString && it.booleanOrNull != null
}
private val uuidPattern = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
private val datePattern = Regex("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z")
private val dateFormat = DateTimeFormatterBuilder().appendInstant(3).toFormatter(Locale.ROOT)
internal val exportUuid: ExportRule = { it is JsonPrimitive && it.isString && uuidPattern.matches(it.content) }
internal val exportDate: ExportRule = { value ->
    value is JsonPrimitive && value.isString && datePattern.matches(value.content) &&
        runCatching { dateFormat.format(Instant.parse(value.content)) == value.content }.getOrDefault(false)
}

internal fun JsonObject.exportText(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content
internal fun exportKey(vararg keys: String): (JsonObject) -> String? = { value ->
    val parts = keys.map { value.exportText(it)?.lowercase(Locale.ROOT) }
    if (parts.any { it == null }) null else parts.joinToString(":")
}
