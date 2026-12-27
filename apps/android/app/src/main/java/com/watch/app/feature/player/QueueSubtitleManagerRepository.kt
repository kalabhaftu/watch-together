package com.watch.app.feature.player

import com.watch.app.BuildConfig
import com.watch.app.core.contracts.MediaSubtitleTrack
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody

@Serializable
private data class QueueSubtitleList(val items: List<MediaSubtitleTrack>)

@Serializable
private data class QueueSubtitleItem(val item: MediaSubtitleTrack)

@Serializable
private data class QueueSubtitleInput(val language: String, val label: String, val content: String)

@Serializable
private data class QueueSubtitleDeleted(val deleted: Boolean)

internal class QueueSubtitleManagerRepository(
    private val http: WatchHttpClient,
    private val roomId: String,
    private val mutationOrigin: suspend () -> String = { http.baseOrigin() },
) {
    private val changed = MutableStateFlow(0L)
    val revision = changed.asStateFlow()

    private fun path(itemId: String, trackId: String? = null): String {
        require(UUID_PATTERN.matches(roomId) && UUID_PATTERN.matches(itemId)) { "Invalid room or queue item." }
        require(trackId == null || UUID_PATTERN.matches(trackId)) { "Invalid subtitle identifier." }
        return "/room-queue-subtitles/${roomId.lowercase()}/${itemId.lowercase()}" +
            (trackId?.let { "/${it.lowercase()}" } ?: "")
    }

    suspend fun list(itemId: String): List<MediaSubtitleTrack> =
        http.get<QueueSubtitleList>(path(itemId)).items.also { items ->
            require(items.size <= SharedSubtitleFile.MAX_TRACKS && items.map { it.id.lowercase() }.distinct().size == items.size &&
                items.map { it.language?.lowercase() }.distinct().size == items.size && items.all(::validTrack)) {
                "The server returned an invalid subtitle list."
            }
        }

    suspend fun add(itemId: String, language: String, label: String, content: String): MediaSubtitleTrack {
        val input = QueueSubtitleInput(SharedSubtitleFile.language(language), SharedSubtitleFile.label(label), content)
        val body = http.json.encodeToString(input).toRequestBody("application/json".toMediaType())
        val track = mutate<QueueSubtitleItem>("POST", path(itemId), body).item
        require(validTrack(track)) { "The server returned an invalid subtitle. Refresh before retrying." }
        changed.value++
        return track
    }

    suspend fun importSubtitle(itemId: String, item: SubtitleSearchItem): MediaSubtitleTrack {
        val body = http.json.encodeToString(item.importSelection()).toRequestBody("application/json".toMediaType())
        val track = mutate<QueueSubtitleItem>("POST", path(itemId) + "/import", body).item
        require(validTrack(track)) { "The server returned an invalid subtitle. Refresh before retrying." }
        changed.value++
        return track
    }

    suspend fun remove(itemId: String, trackId: String) {
        val result = mutate<QueueSubtitleDeleted>("DELETE", path(itemId, trackId), null)
        require(result.deleted) { "The server did not confirm removal. Refresh before retrying." }
        changed.value++
    }

    private suspend inline fun <reified T> mutate(method: String, path: String, body: RequestBody?): T {
        // The API requires an explicitly configured, allowlisted Web origin for these mutations.
        val origin = mutationOrigin().toHttpUrlOrNull() ?: error("Configure the allowed Web origin for subtitle changes.")
        require((origin.isHttps || BuildConfig.DEBUG) && origin.username.isEmpty() && origin.password.isEmpty() &&
            origin.encodedPath == "/" && origin.query == null && origin.fragment == null) { "Invalid subtitle mutation origin." }
        val header = origin.toString().removeSuffix("/")
        return http.executeRaw(method, path, body, mapOf("Origin" to header)) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            http.json.decodeFromString<T>(response.body?.string() ?: error("Empty subtitle response."))
        }
    }

    private fun validTrack(track: MediaSubtitleTrack): Boolean = runCatching {
        UUID_PATTERN.matches(track.id) && track.sizeBytes in 1..SharedSubtitleFile.MAX_TRACK_BYTES.toLong() &&
            SharedSubtitleFile.label(track.label) == track.label && track.language != null &&
            SharedSubtitleFile.language(track.language) == track.language.lowercase()
    }.getOrDefault(false)

    companion object {
        private val UUID_PATTERN = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", RegexOption.IGNORE_CASE)

        fun message(error: Throwable): String = when ((error as? ApiException)?.status) {
            401 -> "Sign in again to manage subtitles."
            403 -> "Only the room owner can manage these subtitles."
            404 -> "This queue item or subtitle is no longer available."
            409 -> "This language may already exist, or the subtitle limit has been reached."
            413 -> "The converted subtitle is too large."
            else -> error.message ?: "The subtitle request failed. Refresh before retrying."
        }
    }
}
