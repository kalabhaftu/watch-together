package com.watch.app.core.contracts

import kotlinx.serialization.Serializable

@Serializable
data class MediaUploadPart(
    val partNumber: Int,
    val sizeBytes: Long,
    val sha256: String,
)

@Serializable
data class MediaUploadSession(
    val id: String,
    val clientUploadId: String,
    val fileName: String,
    val fileSizeBytes: Long,
    val partSizeBytes: Long,
    val partCount: Int,
    val completedParts: List<MediaUploadPart> = emptyList(),
    val expiresAt: String,
    val completionState: String = "uploading",
    val completionError: String? = null,
)

@Serializable
data class MediaAsset(
    val id: String,
    val fileName: String,
    val fileSizeBytes: Long,
    val subtitleBytes: Long = 0,
    val thumbnailAvailable: Boolean = false,
    val sha256: String,
    val createdAt: String,
    val deleteAt: String? = null,
)

@Serializable
data class MediaLibraryResponse(
    val items: List<MediaAsset>,
)

@Serializable
data class MediaUploadSessionsResponse(
    val uploads: List<MediaUploadSession>,
)

@Serializable
data class CreateMediaUploadRequest(
    val clientUploadId: String,
    val fileName: String,
    val fileSizeBytes: Long,
    val expectedAccountId: String? = null,
)

@Serializable
data class CreateMediaUploadResponse(
    val upload: MediaUploadSession? = null,
    val item: MediaAsset? = null,
)

@Serializable
data class MediaProcessingStatus(
    val state: String = "none",
    val progressPercent: Int? = null,
    val hlsReady: Boolean = false,
    val error: String? = null,
)

@Serializable
data class MediaSubtitleTrack(
    val id: String,
    val label: String,
    val language: String? = null,
    val sizeBytes: Long = 0,
)

@Serializable
data class MediaSubtitlesResponse(
    val subtitles: List<MediaSubtitleTrack>,
)
