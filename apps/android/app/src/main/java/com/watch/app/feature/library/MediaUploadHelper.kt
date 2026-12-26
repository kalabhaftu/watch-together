package com.watch.app.feature.library

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import com.watch.app.core.contracts.MediaUploadPart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.InputStream
import java.io.OutputStream
import java.security.MessageDigest
import java.util.Locale
import kotlin.math.ceil

const val MEDIA_UPLOAD_PART_BYTES: Int = 4 * 1024 * 1024
const val MAX_MEDIA_ASSET_BYTES: Long = 2L * 1024L * 1024L * 1024L
const val MAX_MEDIA_LIBRARY_BYTES: Long = 10L * 1024L * 1024L * 1024L
const val MAX_SHARED_SUBTITLE_BYTES: Int = 512 * 1024

internal data class ScannedUploadFile(
    val fileName: String,
    val fileSizeBytes: Long,
    val clientUploadId: String,
    val parts: List<MediaUploadPart>,
)

internal object MediaUploadHelper {
    private val SUPPORTED_VIDEO_REGEX = Regex("^.+\\.(?:mp4|m4v|mov|webm|mkv)$", RegexOption.IGNORE_CASE)

    suspend fun scanMediaUri(
        context: Context,
        accountId: String,
        uri: Uri,
    ): ScannedUploadFile = withContext(Dispatchers.IO) {
        val fileName = resolveDisplayName(context, uri)
        if (!SUPPORTED_VIDEO_REGEX.matches(fileName) || fileName.length > 180) {
            throw IllegalArgumentException("Choose an MP4, M4V, MOV, WebM, or MKV video file.")
        }
        val parts = mutableListOf<MediaUploadPart>()
        var totalSize = 0L
        context.contentResolver.openInputStream(uri)?.use { stream ->
            val buffer = ByteArray(MEDIA_UPLOAD_PART_BYTES)
            var partNumber = 0
            while (true) {
                val read = readUpTo(stream, buffer)
                if (read <= 0) break
                totalSize += read
                if (totalSize > MAX_MEDIA_ASSET_BYTES) {
                    throw IllegalArgumentException("This file exceeds the 2 GiB upload limit.")
                }
                val digest = MessageDigest.getInstance("SHA-256")
                digest.update(buffer, 0, read)
                val shaHex = digest.digest().toHexLower()
                parts.add(MediaUploadPart(partNumber = partNumber, sizeBytes = read.toLong(), sha256 = shaHex))
                partNumber += 1
            }
        } ?: throw IllegalStateException("Unable to open the selected file.")

        if (totalSize <= 0L) throw IllegalArgumentException("The selected file is empty.")

        val partCount = ceil(totalSize.toDouble() / MEDIA_UPLOAD_PART_BYTES.toDouble()).toInt()
        if (parts.size != partCount) throw IllegalStateException("Part calculation mismatch.")

        val clientUploadId = computeClientUploadId(accountId, fileName, totalSize, partCount, parts)
        ScannedUploadFile(
            fileName = fileName,
            fileSizeBytes = totalSize,
            clientUploadId = clientUploadId,
            parts = parts,
        )
    }

    /**
     * Computes deterministic UUIDv8 matching packages/contracts/media-library.ts:
     * SHA-256("watch-media-content-v1\0<accountId>\0<fileName>\0<size>\0<partCount>\0<partIdx>:<partSize>:<sha256>...")
     * with RFC 9562 UUIDv8 version/variant bits applied.
     */
    fun computeClientUploadId(
        accountId: String,
        fileName: String,
        fileSizeBytes: Long,
        partCount: Int,
        parts: List<MediaUploadPart>,
    ): String {
        val fingerprintInput = buildString {
            append("watch-media-content-v1\u0000")
            append(accountId.lowercase(Locale.US))
            append('\u0000')
            append(fileName)
            append('\u0000')
            append(fileSizeBytes)
            append('\u0000')
            append(partCount)
            for (part in parts) {
                append('\u0000')
                append(part.partNumber)
                append(':')
                append(part.sizeBytes)
                append(':')
                append(part.sha256)
            }
        }
        val sha = MessageDigest.getInstance("SHA-256").digest(fingerprintInput.toByteArray(Charsets.UTF_8))
        val uuidBytes = sha.copyOf(16)
        uuidBytes[6] = ((uuidBytes[6].toInt() and 0x0f) or 0x80).toByte()
        uuidBytes[8] = ((uuidBytes[8].toInt() and 0x3f) or 0x80).toByte()
        val hex = uuidBytes.toHexLower()
        return "${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20, 32)}"
    }

    fun convertSubtitleToWebVtt(fileName: String, rawText: String): String {
        val ext = fileName.trim().lowercase(Locale.US).substringAfterLast('.', "")
        if (ext != "srt" && ext != "vtt") {
            throw IllegalArgumentException("Choose an .srt or .vtt subtitle file.")
        }
        val normalized = rawText.removePrefix("\uFEFF").replace("\r\n", "\n").replace('\r', '\n').trim()
        val vtt = if (ext == "srt") {
            val converted = normalized.replace(Regex("(\\d{2,}:\\d{2}:\\d{2}),(\\d{3})"), "$1.$2")
            "WEBVTT\n\n$converted\n"
        } else {
            if (!Regex("^WEBVTT(?:[ \\t].*)?(?:\\n|$)").containsMatchIn(normalized)) {
                throw IllegalArgumentException("This VTT file is missing its WEBVTT header.")
            }
            "$normalized\n"
        }
        if (vtt.toByteArray(Charsets.UTF_8).size > MAX_SHARED_SUBTITLE_BYTES) {
            throw IllegalArgumentException("Subtitles must be 512 KiB or smaller.")
        }
        return vtt
    }

    fun copyStreamWithProgress(
        input: InputStream,
        output: OutputStream,
        totalBytes: Long,
        onProgress: (Long, Long) -> Unit,
    ) {
        val buf = ByteArray(64 * 1024)
        var copied = 0L
        while (true) {
            val read = input.read(buf)
            if (read < 0) break
            output.write(buf, 0, read)
            copied += read
            onProgress(copied, totalBytes)
        }
        output.flush()
    }

    fun readExactBytes(stream: InputStream, scratch: ByteArray, count: Int): ByteArray {
        var offset = 0
        while (offset < count) {
            val read = stream.read(scratch, offset, count - offset)
            if (read < 0) throw IllegalStateException("Unexpected end of file while reading upload part.")
            offset += read
        }
        return scratch.copyOf(count)
    }

    private fun readUpTo(stream: InputStream, buffer: ByteArray): Int {
        var offset = 0
        while (offset < buffer.size) {
            val read = stream.read(buffer, offset, buffer.size - offset)
            if (read < 0) break
            offset += read
        }
        return offset
    }

    private fun resolveDisplayName(context: Context, uri: Uri): String {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) {
                    val name = cursor.getString(idx)?.trim()
                    if (!name.isNullOrEmpty()) return sanitizeFileName(name)
                }
            }
        }
        return sanitizeFileName(uri.lastPathSegment?.substringAfterLast('/') ?: "video.mp4")
    }

    private fun sanitizeFileName(raw: String): String =
        raw.replace(Regex("[\\\\/\\u0000-\\u001f\\u007f-\\u009f]"), "_").take(180)

    private fun ByteArray.toHexLower(): String =
        joinToString("") { "%02x".format(Locale.US, it) }
}

internal fun formatBytes(bytes: Long): String {
    if (bytes < 1024L) return "$bytes B"
    val kib = bytes / 1024.0
    if (kib < 1024.0) return String.format(Locale.US, "%.1f KiB", kib)
    val mib = kib / 1024.0
    if (mib < 1024.0) return String.format(Locale.US, "%.1f MiB", mib)
    return String.format(Locale.US, "%.2f GiB", mib / 1024.0)
}

internal fun formatDurationMs(durationMs: Long): String {
    val totalSeconds = (durationMs / 1000L).coerceAtLeast(0L)
    val hours = totalSeconds / 3600L
    val minutes = (totalSeconds % 3600L) / 60L
    val seconds = totalSeconds % 60L
    return if (hours > 0) {
        String.format(Locale.US, "%d:%02d:%02d", hours, minutes, seconds)
    } else {
        String.format(Locale.US, "%02d:%02d", minutes, seconds)
    }
}
