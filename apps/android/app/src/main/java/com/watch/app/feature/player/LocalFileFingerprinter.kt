package com.watch.app.feature.player

import android.content.ContentResolver
import android.net.Uri
import android.provider.OpenableColumns
import java.io.InputStream
import java.security.MessageDigest
import kotlin.math.min

/**
 * Computes the exact sha-256-sampled-v1 fingerprint matching packages/contracts/local-file-fingerprint.ts.
 */
object LocalFileFingerprinter {
    private const val SMALL_FILE_SAMPLE_BYTES = 512L * 1024L
    private const val EDGE_SAMPLE_BYTES = 128 * 1024

    data class FingerprintedFile(
        val uri: Uri,
        val displayName: String,
        val sizeBytes: Long,
        val digestHex: String,
    )

    fun compute(contentResolver: ContentResolver, uri: Uri): FingerprintedFile {
        var displayName = "Local video"
        var sizeBytes = -1L
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                if (nameIdx >= 0 && !cursor.isNull(nameIdx)) displayName = cursor.getString(nameIdx)
                if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) sizeBytes = cursor.getLong(sizeIdx)
            }
        }
        if (sizeBytes <= 0L) {
            contentResolver.openAssetFileDescriptor(uri, "r")?.use { afd ->
                if (afd.length > 0) sizeBytes = afd.length
            }
        }
        require(sizeBytes > 0L) { "The selected file is empty or its size cannot be read." }

        val digest = MessageDigest.getInstance("SHA-256")
        digest.update("watchparty-local-video-v1:$sizeBytes:".toByteArray(Charsets.UTF_8))

        contentResolver.openInputStream(uri)?.use { stream ->
            if (sizeBytes <= SMALL_FILE_SAMPLE_BYTES) {
                feedBytes(stream, digest, sizeBytes)
            } else {
                val middleOffset = (sizeBytes - EDGE_SAMPLE_BYTES) / 2L
                val endOffset = sizeBytes - EDGE_SAMPLE_BYTES

                feedBytes(stream, digest, EDGE_SAMPLE_BYTES.toLong())
                skipExact(stream, middleOffset - EDGE_SAMPLE_BYTES)
                feedBytes(stream, digest, EDGE_SAMPLE_BYTES.toLong())
                skipExact(stream, endOffset - (middleOffset + EDGE_SAMPLE_BYTES))
                feedBytes(stream, digest, EDGE_SAMPLE_BYTES.toLong())
            }
        } ?: error("Unable to open the selected file.")

        val hex = digest.digest().joinToString("") { "%02x".format(it) }
        return FingerprintedFile(uri = uri, displayName = displayName, sizeBytes = sizeBytes, digestHex = hex)
    }

    private fun feedBytes(stream: InputStream, digest: MessageDigest, count: Long) {
        val buf = ByteArray(16 * 1024)
        var remaining = count
        while (remaining > 0L) {
            val read = stream.read(buf, 0, min(buf.size.toLong(), remaining).toInt())
            if (read <= 0) break
            digest.update(buf, 0, read)
            remaining -= read
        }
    }

    private fun skipExact(stream: InputStream, bytesToSkip: Long) {
        var remaining = bytesToSkip
        val scratch = ByteArray(16 * 1024)
        while (remaining > 0L) {
            val skipped = stream.skip(remaining)
            if (skipped > 0L) {
                remaining -= skipped
            } else {
                val read = stream.read(scratch, 0, min(scratch.size.toLong(), remaining).toInt())
                if (read <= 0) break
                remaining -= read
            }
        }
    }
}
