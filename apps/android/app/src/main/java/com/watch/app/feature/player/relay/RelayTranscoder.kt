package com.watch.app.feature.player.relay

import android.content.Context
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.SystemClock
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive

/** Streams native codec output to the relay without writing a converted copy to disk. */
internal class RelayTranscoder(private val context: Context, private val uri: Uri) {
    private fun inspect(): List<MediaFormat> {
        val extractor = MediaExtractor()
        return try {
            extractor.setDataSource(context, uri, null)
            (0 until extractor.trackCount).map(extractor::getTrackFormat)
        } finally {
            extractor.release()
        }
    }

    fun needsTranscode(): Boolean {
        val formats = inspect()
        val video = formats.firstOrNull { it.getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true }
            ?: error("This file has no supported video track.")
        val audio = formats.firstOrNull { it.getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true }
        return video.getString(MediaFormat.KEY_MIME) != "video/avc" ||
            (video.containsKey(MediaFormat.KEY_ROTATION) && video.getInteger(MediaFormat.KEY_ROTATION) != 0) ||
            (audio != null && audio.getString(MediaFormat.KEY_MIME) != "audio/mp4a-latm")
    }

    suspend fun stream(
        positionMs: Long,
        onFormats: (List<MediaFormat>) -> Unit,
        onSample: suspend (Int, RelayEncodedSample) -> Unit,
    ) {
        val formats = inspect()
        val video = formats.indexOfFirst { it.getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true }
        val audio = formats.indexOfFirst { it.getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true }
        require(video >= 0) { "This file has no supported video track." }
        val origin = positionMs.coerceIn(0, Long.MAX_VALUE / 1000) * 1000
        val tracks = mutableListOf<RelayCodecTrack>()
        try {
            tracks += RelayVideoTrack(context, uri, video, origin)
            if (audio >= 0) tracks += RelayAudioTrack(context, uri, audio, origin)
            tracks.forEach { it.open() }
            val pending = ArrayDeque<RelayEncodedSample>()
            var pendingBytes = 0
            var configured = false
            var lastProgress = SystemClock.elapsedRealtime()
            while (tracks.any { !it.ended }) {
                currentCoroutineContext().ensureActive()
                var progress = false
                for (track in tracks) {
                    if (track.pump()) progress = true
                    track.drain()?.let { sample ->
                        pending.addLast(sample)
                        pendingBytes += sample.bytes.size
                        progress = true
                    }
                }
                if (!configured && tracks.all { it.outputFormat != null }) {
                    onFormats(tracks.map { requireNotNull(it.outputFormat) })
                    configured = true
                }
                if (configured) {
                    while (pending.isNotEmpty()) {
                        val sample = pending.removeFirst()
                        pendingBytes -= sample.bytes.size
                        onSample(tracks.indexOf(sample.track), sample)
                    }
                } else {
                    require(pending.size <= 64 && pendingBytes <= 8 * 1024 * 1024) {
                        "The encoders did not produce their output formats in time."
                    }
                }
                if (progress) lastProgress = SystemClock.elapsedRealtime()
                else {
                    check(SystemClock.elapsedRealtime() - lastProgress < 15000) { "The native video encoder stalled." }
                    delay(2)
                }
            }
            check(configured) { "The native encoders did not produce playable media." }
        } finally {
            tracks.forEach { runCatching { it.close() } }
        }
    }
}
