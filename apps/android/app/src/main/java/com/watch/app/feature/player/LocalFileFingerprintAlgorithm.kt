package com.watch.app.feature.player

import java.security.MessageDigest

/** Sample layout shared with packages/contracts/local-file-fingerprint.ts. */
internal object LocalFileFingerprintAlgorithm {
    const val FULL_SAMPLE_LIMIT = 512L * 1024L
    private const val EDGE_BYTES = 128 * 1024

    fun digest(sizeBytes: Long, feed: (offset: Long, length: Int, digest: MessageDigest) -> Unit): String {
        require(sizeBytes > 0) { "The selected file is empty." }
        val digest = MessageDigest.getInstance("SHA-256")
        digest.update("watchparty-local-video-v1:$sizeBytes:".toByteArray(Charsets.UTF_8))
        if (sizeBytes <= FULL_SAMPLE_LIMIT) {
            feed(0, sizeBytes.toInt(), digest)
        } else {
            for (offset in listOf(0L, (sizeBytes - EDGE_BYTES) / 2, sizeBytes - EDGE_BYTES)) {
                feed(offset, EDGE_BYTES, digest)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
}
