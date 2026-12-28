package com.watch.app.feature.library

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import com.watch.app.core.contracts.CreateMediaUploadRequest
import com.watch.app.core.contracts.AddQueueItemRequest
import com.watch.app.core.contracts.CreateMediaUploadResponse
import com.watch.app.core.contracts.MediaAsset
import com.watch.app.core.contracts.MediaLibraryResponse
import com.watch.app.core.contracts.MediaProcessingStatus
import com.watch.app.core.contracts.MediaUploadPart
import com.watch.app.core.contracts.MediaUploadSession
import com.watch.app.core.contracts.MediaUploadSessionsResponse
import com.watch.app.core.contracts.PersonalWatchlistItem
import com.watch.app.core.contracts.PersonalWatchlistResponse
import com.watch.app.core.contracts.QueueItem
import com.watch.app.core.contracts.RecordWatchHistoryRequest
import com.watch.app.core.contracts.RoomListResponse
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.contracts.WatchHistoryItem
import com.watch.app.core.contracts.WatchHistoryResponse
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.player.importSelection
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.io.FileOutputStream

@Serializable
data class ProcessingJobDetail(
    val id: String,
    val state: String,
    val stage: String,
    val progressPercent: Int? = null,
    val attemptCount: Int = 0,
    val errorCode: String? = null,
    val createdAt: String,
    val updatedAt: String,
    val completedAt: String? = null,
)

@Serializable
data class ProcessingMetadata(
    val durationMs: Long,
    val width: Int,
    val height: Int,
    val videoCodec: String,
    val audioCodec: String? = null,
    val videoBitrateBps: Long? = null,
    val audioBitrateBps: Long? = null,
)

@Serializable
data class ProcessingRendition(
    val profile: String,
    val width: Int,
    val height: Int,
    val videoCodec: String,
    val audioCodec: String? = null,
    val videoBitrateBps: Long,
    val audioBitrateBps: Long? = null,
    val segmentCount: Int,
    val totalBytes: Long,
)

@Serializable
data class ProcessingThumbnail(
    val width: Int,
    val height: Int,
    val totalBytes: Long,
)

@Serializable
data class ProcessingJobResponse(
    val job: ProcessingJobDetail,
    val metadata: ProcessingMetadata? = null,
    val renditions: List<ProcessingRendition> = emptyList(),
    val thumbnail: ProcessingThumbnail? = null,
) {
    fun toSummary(): MediaProcessingStatus = MediaProcessingStatus(
        state = job.state,
        progressPercent = job.progressPercent,
        hlsReady = job.state == "ready" && renditions.isNotEmpty(),
        error = job.errorCode,
    )
}

@Serializable
data class SharedSubtitleTrackItem(
    val id: String,
    val language: String,
    val label: String,
    val sizeBytes: Long,
    val createdAt: String,
)

@Serializable
private data class SharedSubtitlesListResponse(val items: List<SharedSubtitleTrackItem>)

@Serializable
private data class SharedSubtitleItemResponse(val item: SharedSubtitleTrackItem)

@Serializable
private data class CreateSharedSubtitleRequest(val language: String, val label: String, val content: String)

@Serializable
private data class AddPersonalWatchlistBody(val sourceUrl: String, val title: String? = null)

@Serializable
private data class PersonalWatchlistItemResponse(val item: PersonalWatchlistItem)

@Serializable
private data class WatchHistoryItemResponse(val item: WatchHistoryItem)

@Serializable
data class SharedRoomQueueResponse(val item: QueueItem, val revision: Int)

sealed interface MediaUploadResult {
    data class Completed(val asset: MediaAsset) : MediaUploadResult
    data class Pending(val session: MediaUploadSession) : MediaUploadResult
}

class MediaLibraryRepository(private val http: WatchHttpClient) {
    internal fun watchlistArtworkLoader() = WatchlistArtworkLoader(http)
    internal val deletionSchedules = MediaDeletionScheduleRepository(http)

    suspend fun listAssets(): List<MediaAsset> =
        http.get<MediaLibraryResponse>("/media-library").items

    suspend fun listUploads(): List<MediaUploadSession> =
        http.get<MediaUploadSessionsResponse>("/media-library/uploads").uploads

    suspend fun createUpload(request: CreateMediaUploadRequest): CreateMediaUploadResponse =
        http.postJson("/media-library/uploads", request)

    suspend fun getUpload(uploadId: String): CreateMediaUploadResponse =
        http.get("/media-library/uploads/$uploadId")

    suspend fun uploadPart(uploadId: String, partNumber: Int, bytes: ByteArray, sha256: String): MediaUploadPart =
        http.uploadBytes(
            method = "PUT",
            path = "/media-library/uploads/$uploadId/parts/$partNumber",
            bytes = bytes,
            extraHeaders = mapOf("X-Part-Sha256" to sha256),
        )

    suspend fun completeUpload(uploadId: String): CreateMediaUploadResponse =
        http.postEmpty("/media-library/uploads/$uploadId/complete")

    suspend fun cancelUpload(uploadId: String) {
        http.deleteNoContent("/media-library/uploads/$uploadId")
    }

    suspend fun deleteAsset(assetId: String) {
        http.deleteNoContent("/media-library/$assetId")
    }

    suspend fun getProcessing(assetId: String): ProcessingJobResponse =
        http.get("/media-library/$assetId/processing")

    suspend fun retryProcessing(assetId: String): ProcessingJobResponse =
        http.postEmpty("/media-library/$assetId/processing/retry")

    suspend fun cancelProcessing(assetId: String): ProcessingJobResponse =
        http.delete("/media-library/$assetId/processing")

    suspend fun listSubtitles(assetId: String): List<SharedSubtitleTrackItem> =
        http.get<SharedSubtitlesListResponse>("/media-library/$assetId/subtitles").items

    suspend fun createSubtitle(assetId: String, language: String, label: String, content: String): SharedSubtitleTrackItem {
        val origin = http.serverConfig.browserOrigin()
        val input = CreateSharedSubtitleRequest(language.trim().lowercase(), label.trim(), content)
        val body = http.json.encodeToString(input).toRequestBody("application/json".toMediaType())
        return http.executeRaw("POST", "/media-library/$assetId/subtitles", body, mapOf("Origin" to origin)) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            http.json.decodeFromString<SharedSubtitleItemResponse>(response.body?.string().orEmpty()).item
        }
    }

    internal fun subtitleSearch() = com.watch.app.feature.player.SubtitleSearchRepository(http)

    internal suspend fun importSubtitle(assetId: String, item: com.watch.app.feature.player.SubtitleSearchItem): SharedSubtitleTrackItem {
        require(Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$").matches(assetId)) { "Invalid media identifier." }
        val origin = http.serverConfig.browserOrigin()
        val body = http.json.encodeToString(item.importSelection()).toRequestBody("application/json".toMediaType())
        return http.executeRaw("POST", "/media-library/${assetId.lowercase()}/subtitles/import", body, mapOf("Origin" to origin)) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            val track = http.json.decodeFromString<SharedSubtitleItemResponse>(response.body?.string().orEmpty()).item
            require(Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$").matches(track.id) &&
                track.language == item.language && track.sizeBytes in 1..524288 &&
                track.label.length in 1..64 && runCatching { java.time.Instant.parse(track.createdAt) }.isSuccess) {
                "The server returned an invalid subtitle. Refresh before retrying."
            }
            track
        }
    }

    suspend fun deleteSubtitle(assetId: String, subtitleId: String) {
        val origin = http.serverConfig.browserOrigin()
        http.executeRaw("DELETE", "/media-library/$assetId/subtitles/$subtitleId", null, mapOf("Origin" to origin)) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
        }
    }

    suspend fun assetPlaybackUrl(assetId: String): String =
        http.url("/media-library/$assetId/playback")

    suspend fun mediaLibraryUrl(): String = http.url("/media-library")

    suspend fun assetThumbnailUrl(assetId: String): String =
        http.url("/media-library/$assetId/thumbnail")

    suspend fun listRooms(): List<RoomSummary> =
        http.get<RoomListResponse>("/rooms").rooms

    suspend fun addLinkToRoomQueue(roomId: String, item: PersonalWatchlistItem) {
        val result = http.postJson<AddQueueItemRequest, SharedRoomQueueResponse>(
            "/rooms/$roomId/queue",
            AddQueueItemRequest(sourceUrl = item.sourceUrl, title = item.title.take(120)),
        )
        require(result.item.roomId.equals(roomId, ignoreCase = true)) {
            "The room queue returned an unexpected response. Refresh before retrying."
        }
    }

    /**
     * Shares a private MP4/WebM library asset to a room queue.
     * RoomQueueController.addMediaAssetQueueItem requires an allowed Origin header.
     */
    suspend fun shareAssetToRoom(roomId: String, assetId: String): SharedRoomQueueResponse {
        val originHeader = http.serverConfig.browserOrigin()
        return http.executeRaw(
            method = "POST",
            path = "/rooms/${roomId.lowercase()}/queue/media-assets/${assetId.lowercase()}",
            body = ByteArray(0).toRequestBody(null),
            extraHeaders = mapOf("Origin" to originHeader),
        ) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            http.json.decodeFromString<SharedRoomQueueResponse>(response.body?.string().orEmpty())
        }
    }

    suspend fun downloadAssetToDownloads(
        context: Context,
        asset: MediaAsset,
        onProgress: (downloadedBytes: Long, totalBytes: Long) -> Unit,
    ): String {
        val mime = when {
            asset.fileName.endsWith(".mp4", ignoreCase = true) -> "video/mp4"
            asset.fileName.endsWith(".webm", ignoreCase = true) -> "video/webm"
            asset.fileName.endsWith(".mkv", ignoreCase = true) -> "video/x-matroska"
            asset.fileName.endsWith(".mov", ignoreCase = true) -> "video/quicktime"
            else -> "application/octet-stream"
        }
        return http.executeRaw("GET", "/media-library/${asset.id}/content", null) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            val body = response.body ?: throw ApiException(response.code, "empty_body", "Download stream was empty.")
            val total = body.contentLength().takeIf { it > 0 } ?: asset.fileSizeBytes
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val resolver = context.contentResolver
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, asset.fileName)
                    put(MediaStore.Downloads.MIME_TYPE, mime)
                    put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/Watch")
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("Unable to create download file in Downloads/Watch.")
                try {
                    resolver.openOutputStream(itemUri)?.use { out ->
                        MediaUploadHelper.copyStreamWithProgress(body.byteStream(), out, total, onProgress)
                    } ?: throw IllegalStateException("Unable to open Downloads output stream.")
                    resolver.update(itemUri, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
                    "Downloads/Watch/${asset.fileName}"
                } catch (t: Throwable) {
                    runCatching { resolver.delete(itemUri, null, null) }
                    throw t
                }
            } else {
                val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                    ?: File(context.filesDir, "downloads")
                if (!dir.exists()) dir.mkdirs()
                val outFile = File(dir, asset.fileName)
                FileOutputStream(outFile).use { out ->
                    MediaUploadHelper.copyStreamWithProgress(body.byteStream(), out, total, onProgress)
                }
                outFile.absolutePath
            }
        }
    }

    suspend fun uploadMediaFromUri(
        context: Context,
        accountId: String,
        uri: Uri,
        onProgress: (completedParts: Int, totalParts: Int) -> Unit,
    ): MediaUploadResult {
        val scanned = MediaUploadHelper.scanMediaUri(context, accountId, uri)
        val initial = createUpload(
            CreateMediaUploadRequest(
                clientUploadId = scanned.clientUploadId,
                fileName = scanned.fileName,
                fileSizeBytes = scanned.fileSizeBytes,
                expectedAccountId = accountId.lowercase(),
            ),
        )
        initial.item?.let { return MediaUploadResult.Completed(it) }
        val session = initial.upload ?: throw IllegalStateException("Server did not return an upload session.")
        return uploadRemainingPartsAndComplete(context, uri, session, scanned.parts, onProgress)
    }

    suspend fun resumeUploadFromUri(
        context: Context,
        accountId: String,
        session: MediaUploadSession,
        uri: Uri,
        onProgress: (completedParts: Int, totalParts: Int) -> Unit,
    ): MediaUploadResult {
        val scanned = MediaUploadHelper.scanMediaUri(context, accountId, uri)
        if (!scanned.clientUploadId.equals(session.clientUploadId, ignoreCase = true)) {
            throw IllegalArgumentException("Selected file does not match ${session.fileName}.")
        }
        return uploadRemainingPartsAndComplete(context, uri, session, scanned.parts, onProgress)
    }

    suspend fun finalizePendingUpload(uploadId: String): MediaUploadResult {
        val res = completeUpload(uploadId)
        res.item?.let { return MediaUploadResult.Completed(it) }
        val session = res.upload ?: return pollUntilFinalized(uploadId)
        return if (session.completionState == "processing") {
            pollUntilFinalized(uploadId, fallback = session)
        } else {
            MediaUploadResult.Pending(session)
        }
    }

    private suspend fun uploadRemainingPartsAndComplete(
        context: Context,
        uri: Uri,
        session: MediaUploadSession,
        parts: List<MediaUploadPart>,
        onProgress: (completedParts: Int, totalParts: Int) -> Unit,
    ): MediaUploadResult {
        val completedSet = session.completedParts.map { it.partNumber }.toMutableSet()
        onProgress(completedSet.size, session.partCount)

        withContext(Dispatchers.IO) {
            context.contentResolver.openInputStream(uri)?.use { stream ->
                val buffer = ByteArray(MEDIA_UPLOAD_PART_BYTES)
                for (part in parts) {
                    val bytes = MediaUploadHelper.readExactBytes(stream, buffer, part.sizeBytes.toInt())
                    if (part.partNumber in completedSet) continue
                    uploadPart(session.id, part.partNumber, bytes, part.sha256)
                    completedSet.add(part.partNumber)
                    onProgress(completedSet.size, session.partCount)
                }
            } ?: throw IllegalStateException("Unable to read the selected media file.")
        }

        val completed = completeUpload(session.id)
        completed.item?.let { return MediaUploadResult.Completed(it) }
        val next = completed.upload ?: return pollUntilFinalized(session.id)
        return if (next.completionState == "processing") {
            pollUntilFinalized(session.id, fallback = next)
        } else {
            MediaUploadResult.Pending(next)
        }
    }

    private suspend fun pollUntilFinalized(uploadId: String, fallback: MediaUploadSession? = null): MediaUploadResult {
        var latest = fallback
        repeat(12) {
            delay(1_000)
            val status = runCatching { getUpload(uploadId) }.getOrNull() ?: return@repeat
            status.item?.let { return MediaUploadResult.Completed(it) }
            status.upload?.let {
                latest = it
                if (it.completionState != "processing") return MediaUploadResult.Pending(it)
            }
        }
        return latest?.let { MediaUploadResult.Pending(it) }
            ?: throw IllegalStateException("Upload finalization is still running on the server.")
    }

    internal suspend fun listWatchlist(cache: WatchlistRevalidationCache<PersonalWatchlistResponse>? = null): List<PersonalWatchlistItem> =
        readConditionalWatchlist(http, "/watchlist", cache) { it.items.size <= 250 }.items

    suspend fun addToWatchlist(sourceUrl: String, title: String?): PersonalWatchlistItem =
        mutateWatchlist { http.postJson<AddPersonalWatchlistBody, PersonalWatchlistItemResponse>(
            "/watchlist",
            AddPersonalWatchlistBody(
                sourceUrl = sourceUrl.trim(),
                title = title?.trim()?.takeIf { it.isNotEmpty() },
            ),
        ).item }

    suspend fun removeFromWatchlist(itemId: String) {
        mutateWatchlist { http.deleteNoContent("/watchlist/$itemId") }
    }

    suspend fun listWatchHistory(): List<WatchHistoryItem> =
        http.get<WatchHistoryResponse>("/watch-history").items

    suspend fun recordWatchHistory(
        expectedAccountId: String,
        sourceUrl: String,
        title: String?,
        positionMs: Long,
        durationMs: Long,
    ): WatchHistoryItem = http.postJson<RecordWatchHistoryRequest, WatchHistoryItemResponse>(
        "/watch-history",
        RecordWatchHistoryRequest(
            expectedAccountId = expectedAccountId.lowercase(),
            sourceUrl = sourceUrl.trim(),
            title = title?.trim()?.takeIf { it.isNotEmpty() },
            positionMs = positionMs.coerceAtLeast(0L),
            durationMs = durationMs.coerceAtLeast(0L),
        ),
    ).item

    suspend fun removeWatchHistoryItem(id: String) {
        http.deleteNoContent("/watch-history/$id")
    }

    suspend fun clearWatchHistory() {
        http.deleteNoContent("/watch-history")
    }
}
