package com.watch.app.core.contracts

import kotlinx.serialization.Serializable

@Serializable
data class LocalFileFingerprint(
    val algorithm: String = "sha-256-sampled-v1",
    val digestHex: String,
)

@Serializable
data class PlaybackSource(
    val kind: String,
    val url: String? = null,
    val fingerprint: LocalFileFingerprint? = null,
)

@Serializable
data class PlaybackSnapshot(
    val roomId: String,
    val revision: Int,
    val streamSessionId: String? = null,
    val source: PlaybackSource,
    val title: String,
    val positionMs: Long,
    val isPlaying: Boolean,
    val playbackRate: Double = 1.0,
    val loop: Boolean = false,
    val currentQueueItemId: String? = null,
    val updatedAt: String,
)

@Serializable
data class PlaybackResponse(
    val playback: PlaybackSnapshot? = null,
    val serverTime: String,
)

@Serializable
data class PlaybackCommandRequest(
    val expectedRevision: Int,
    val command: String,
    val source: PlaybackSource? = null,
    val title: String? = null,
    val positionMs: Long? = null,
    val playbackRate: Double? = null,
    val loop: Boolean? = null,
)

@Serializable
data class QueueItem(
    val id: String,
    val roomId: String,
    val sourceUrl: String,
    val title: String,
    val position: Int,
    val addedAt: String,
    val addedByUserId: String,
)

@Serializable
data class RoomQueueResponse(
    val items: List<QueueItem>,
    val revision: Int,
    val currentQueueItemId: String? = null,
)

@Serializable
data class AddQueueItemRequest(
    val sourceUrl: String,
    val title: String,
)

@Serializable
data class QueueImportRequest(
    val expectedRevision: Int,
    val items: List<AddQueueItemRequest>,
)

@Serializable
data class QueueRemoveRequest(
    val expectedRevision: Int,
)

@Serializable
data class QueueMoveRequest(
    val expectedRevision: Int,
    val direction: String, // "up" | "down"
)

@Serializable
data class QueueNextRequest(
    val expectedRevision: Int,
    val itemId: String? = null,
)

@Serializable
data class QueueSuggestion(
    val id: String,
    val roomId: String,
    val sourceUrl: String,
    val title: String,
    val suggestedByUserId: String,
    val suggestedByDisplayName: String = "",
    val createdAt: String,
)

@Serializable
data class QueueSuggestionsResponse(
    val suggestions: List<QueueSuggestion>,
)

@Serializable
data class YouTubeEligibilityResponse(
    val status: String = "unavailable",
    val reason: String? = null,
)

@Serializable
data class YouTubeVideoCandidate(
    val videoId: String,
    val title: String,
) {
    val watchUrl: String get() = "https://www.youtube.com/watch?v=$videoId"
}

@Serializable
data class YouTubeSearchResponse(
    val status: String = "unavailable",
    val items: List<YouTubeVideoCandidate> = emptyList(),
    val reason: String? = null,
)

@Serializable
data class YouTubePlaylistResponse(
    val status: String = "unavailable",
    val playlistId: String? = null,
    val items: List<YouTubeVideoCandidate> = emptyList(),
    val nextPageToken: String? = null,
    val reason: String? = null,
)

@Serializable
data class WatchHistoryItem(
    val id: String,
    val sourceUrl: String,
    val title: String,
    val mediaType: String = "video",
    val positionMs: Long = 0,
    val durationMs: Long? = null,
    val lastWatchedAt: String,
)

@Serializable
data class WatchHistoryResponse(
    val items: List<WatchHistoryItem>,
)

@Serializable
data class RecordWatchHistoryRequest(
    val expectedAccountId: String,
    val sourceUrl: String,
    val title: String? = null,
    val positionMs: Long,
    val durationMs: Long,
)
