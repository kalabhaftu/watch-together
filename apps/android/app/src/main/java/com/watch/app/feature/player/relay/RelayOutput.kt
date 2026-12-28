package com.watch.app.feature.player.relay

import android.media.MediaFormat
import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.MediaFormatUtil
import androidx.media3.common.util.UnstableApi
import androidx.media3.muxer.BufferInfo
import androidx.media3.muxer.FragmentedMp4Muxer
import kotlinx.coroutines.delay
import java.nio.ByteBuffer

/** Packages both copied and encoded samples into the same bounded relay window. */
@OptIn(UnstableApi::class)
internal class RelayOutput(
    private val relay: RoomHlsRelay,
    private val playing: () -> Boolean,
    private val rate: () -> Double,
    private val onReady: suspend (String) -> Unit,
) {
    private val sink = HlsFragmentSink()
    private var muxer: FragmentedMp4Muxer? = null
    private var tracks = emptyList<Int>()
    private var uploadedInit = false
    private var published = false
    private var scheduledMs = SystemClock.elapsedRealtime().toDouble()
    private var previousUs = 0L
    private var lastFragmentEnd = 0L
    private var heartbeat = SystemClock.elapsedRealtime()

    fun configure(formats: List<MediaFormat>) {
        check(muxer == null && formats.isNotEmpty())
        val output = FragmentedMp4Muxer.Builder(sink).setFragmentDurationMs(2000)
            .setSampleCopyingEnabled(true).build()
        muxer = output
        tracks = formats.map { output.addTrack(MediaFormatUtil.createFormatFromMediaFormat(it)) }
    }

    suspend fun write(track: Int, bytes: ByteBuffer, timeUs: Long, keyFrame: Boolean) {
        while (!playing()) {
            delay(250)
            if (SystemClock.elapsedRealtime() - heartbeat >= 10000) {
                relay.heartbeat()
                heartbeat = SystemClock.elapsedRealtime()
            }
            scheduledMs = SystemClock.elapsedRealtime().toDouble()
        }
        val elapsed = timeUs.coerceAtLeast(0)
        scheduledMs += (elapsed - previousUs).coerceAtLeast(0L) / 1000.0 / rate().coerceIn(0.25, 2.0)
        previousUs = maxOf(previousUs, elapsed)
        while (playing() && scheduledMs > SystemClock.elapsedRealtime()) {
            delay((scheduledMs - SystemClock.elapsedRealtime()).toLong().coerceIn(1, 250))
        }
        while (!playing()) {
            delay(250)
            if (SystemClock.elapsedRealtime() - heartbeat >= 10000) {
                relay.heartbeat()
                heartbeat = SystemClock.elapsedRealtime()
            }
            scheduledMs = SystemClock.elapsedRealtime().toDouble()
        }
        sink.sampleTimeUs = previousUs
        val flags = if (keyFrame) C.BUFFER_FLAG_KEY_FRAME else 0
        requireNotNull(muxer).writeSampleData(tracks[track], bytes, BufferInfo(elapsed, bytes.remaining(), flags))
        if (!uploadedInit) sink.initialization?.let { relay.initialize(it); uploadedInit = true }
        while (sink.fragments.isNotEmpty()) {
            val fragment = sink.fragments.removeFirst()
            val duration = (fragment.endUs - lastFragmentEnd) / 1_000_000.0
            lastFragmentEnd = fragment.endUs
            if (relay.segment(fragment.bytes, duration) && !published) {
                published = true
                onReady(requireNotNull(relay.masterPath))
            }
        }
    }

    fun close() { runCatching { muxer?.close() }; muxer = null }
}
