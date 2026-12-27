package com.watch.app.feature.player

import android.content.ContentResolver
import android.net.Uri
import android.provider.OpenableColumns
import java.io.IOException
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

        val descriptor = contentResolver.openAssetFileDescriptor(uri, "r")
            ?: error("Unable to open the selected file.")
        descriptor.use { asset ->
            asset.createInputStream().use { stream ->
                if (sizeBytes <= SMALL_FILE_SAMPLE_BYTES) {
                    feedBytes(stream, digest, sizeBytes)
                } else {
                    val offsets = listOf(0L, (sizeBytes - EDGE_SAMPLE_BYTES) / 2L, sizeBytes - EDGE_SAMPLE_BYTES)
                    for (offset in offsets) {
                        try {
                            stream.channel.position(asset.startOffset + offset)
                        } catch (e: IOException) {
                            throw IllegalArgumentException("This provider cannot seek. Choose a video stored on this device.", e)
                        }
                        feedBytes(stream, digest, EDGE_SAMPLE_BYTES.toLong())
                    }
                }
            }
        }

        val hex = digest.digest().joinToString("") { "%02x".format(it) }
        return FingerprintedFile(uri = uri, displayName = displayName, sizeBytes = sizeBytes, digestHex = hex)
    }

    private fun feedBytes(stream: InputStream, digest: MessageDigest, count: Long) {
        val buf = ByteArray(16 * 1024)
        var remaining = count
        while (remaining > 0L) {
            val read = stream.read(buf, 0, min(buf.size.toLong(), remaining).toInt())
            check(read > 0) { "The selected file changed or could not be read completely." }
            digest.update(buf, 0, read)
            remaining -= read
        }
    }

}
