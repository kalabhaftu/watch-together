package com.watch.app.feature.rooms

import com.watch.app.BuildConfig
import com.watch.app.core.contracts.ExternalQueueSource
import com.watch.app.core.contracts.QueueItem
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import java.net.URI
import java.time.Instant
import java.util.UUID

@Serializable
data class RoomQueueSuggestion(
    val id: String,
    val roomId: String,
    val addedByUserId: String,
    val sourceUrl: String,
    val title: String,
    val createdAt: String,
)

@Serializable private data class SuggestionListResponse(val suggestions: List<RoomQueueSuggestion>)
@Serializable private data class SuggestionResponse(val suggestion: RoomQueueSuggestion)
@Serializable private data class SuggestionApprovalResponse(val item: QueueItem, val revision: Int)

/** Mirrors the external source constraints used by the room API. */
internal fun suggestionValidationError(sourceUrl: String, title: String?): String? {
    val source = sourceUrl.trim()
    if (source.length > 2048 || source.toByteArray().size > 2048 || source.any { it.code < 32 || it.code == 127 }) {
        return "Enter a valid HTTPS video link of up to 2,048 bytes."
    }
    val uri = runCatching { URI(source) }.getOrNull() ?: return "Enter a valid HTTPS video link."
    val host = uri.host?.lowercase()?.trimEnd('.')?.removePrefix("[")?.removeSuffix("]")
    val local = host in setOf("localhost", "127.0.0.1", "::1")
    val catalog = host != null && listOf("themoviedb.org", "tmdb.org").any { host == it || host.endsWith(".$it") }
    val path = uri.path.orEmpty().lowercase()
    val magnet = com.watch.app.core.contracts.readMagnetSource(source)
    if (magnet == null && (host.isNullOrBlank() || uri.rawUserInfo != null || catalog || path.startsWith("/api/room-media/") ||
        !(uri.scheme.equals("https", true) || (BuildConfig.DEBUG && local && uri.scheme.equals("http", true))))) {
        return "Enter a valid HTTPS video link or magnet link."
    }
    val name = title?.trim().orEmpty()
    if (name.codePointCount(0, name.length) > 120 || name.toByteArray().size > 480 || name.any { it.code < 32 || it.code == 127 }) {
        return "The title must be at most 120 characters."
    }
    return null
}

class QueueSuggestionsRepository(private val http: WatchHttpClient) {
    suspend fun list(roomId: String): List<RoomQueueSuggestion> {
        val response = http.get<SuggestionListResponse>(path(roomId))
        check(response.suggestions.size <= 100) { "The suggestion service returned an unexpected response." }
        return response.suggestions.map { validate(it, roomId) }
    }

    suspend fun create(roomId: String, sourceUrl: String, title: String?): RoomQueueSuggestion {
        val source = sourceUrl.trim()
        val name = title?.trim()?.takeIf { it.isNotEmpty() }
        require(suggestionValidationError(source, name) == null) { suggestionValidationError(source, name) ?: "Invalid suggestion." }
        val response = http.postJson<ExternalQueueSource, SuggestionResponse>(path(roomId), ExternalQueueSource(source, name))
        return validate(response.suggestion, roomId)
    }

    suspend fun remove(roomId: String, id: String) {
        require(isId(id)) { "Invalid suggestion identifier." }
        val response = http.delete<SuggestionResponse>("${path(roomId)}/$id")
        check(validate(response.suggestion, roomId).id.equals(id, true)) { "The suggestion service returned an unexpected response." }
    }

    suspend fun approve(roomId: String, id: String) {
        require(isId(id)) { "Invalid suggestion identifier." }
        val response = http.postEmpty<SuggestionApprovalResponse>("${path(roomId)}/$id/approve")
        check(response.item.roomId.equals(roomId, true) && response.revision >= 0) {
            "The suggestion service returned an unexpected response."
        }
    }

    private fun path(roomId: String): String {
        require(isId(roomId)) { "Invalid room identifier." }
        return "/rooms/$roomId/queue-suggestions"
    }

    private fun validate(suggestion: RoomQueueSuggestion, roomId: String): RoomQueueSuggestion {
        check(isId(suggestion.id) && isId(suggestion.addedByUserId) && suggestion.roomId.equals(roomId, true) &&
            suggestion.title.isNotBlank() && suggestionValidationError(suggestion.sourceUrl, suggestion.title) == null &&
            runCatching { Instant.parse(suggestion.createdAt) }.isSuccess) {
            "The suggestion service returned an unexpected response."
        }
        return suggestion
    }

    private fun isId(value: String): Boolean = runCatching {
        val id = UUID.fromString(value)
        id.toString().equals(value, true) && id.version() in 1..8 && id.variant() == 2
    }.getOrDefault(false)
}
