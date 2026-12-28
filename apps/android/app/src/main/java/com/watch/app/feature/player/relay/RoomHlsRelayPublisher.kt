package com.watch.app.feature.player.relay

import android.content.Context
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.MediaFormatUtil
import androidx.media3.common.util.UnstableApi
import androidx.media3.muxer.BufferInfo
import androidx.media3.muxer.FragmentedMp4Muxer
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.nio.ByteBuffer

internal data class RelayPublisherState(val starting: Boolean = false, val publishing: Boolean = false, val error: String? = null)

/**
 * Publishes compatible local AVC/AAC samples as rolling fragmented MP4.
 * Devices can use the LiveKit stream for files that require decoding or transcoding.
 */
@OptIn(UnstableApi::class)
internal class RoomHlsRelayPublisher(
    context: Context, private val roomId: String, private val http: WatchHttpClient,
    private val main: CoroutineScope, private val onReady: (String) -> Unit,
) {
    private val context = context.applicationContext
    private val worker = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mutableState = MutableStateFlow(RelayPublisherState())
    val state = mutableState.asStateFlow()
    private var job: Job? = null
    @Volatile private var operation = 0L
    @Volatile private var playing = true
    @Volatile private var rate = 1.0
    @Volatile private var master: String? = null
    private var digest: String? = null
    private var observed = false

    fun update(snapshot: PlaybackSnapshot?) {
        val path = master
        if (path != null && snapshot?.source?.url == path) {
            observed = true
            playing = snapshot.isPlaying
            rate = snapshot.playbackRate.coerceIn(0.25, 2.0)
        } else if (observed || (snapshot?.source?.fingerprint?.digestHex != digest && job != null)) {
            stop()
        }
    }

    fun start(uri: Uri, snapshot: PlaybackSnapshot, positionMs: Long) {
        val fingerprint = snapshot.source.fingerprint?.digestHex ?: return
        if (uri.scheme != "content" || snapshot.source.kind != "local-file" || !snapshot.isPlaying) return
        stop()
        digest = fingerprint
        playing = true
        rate = snapshot.playbackRate.coerceIn(0.25, 2.0)
        val token = ++operation
        mutableState.value = RelayPublisherState(starting = true)
        job = worker.launch {
            val relay = RoomHlsRelay(http, roomId)
            val extractor = MediaExtractor()
            var muxer: FragmentedMp4Muxer? = null
            try {
                extractor.setDataSource(context, uri, null)
                val tracks = mutableMapOf<Int, Int>()
                val sink = HlsFragmentSink()
                val output = FragmentedMp4Muxer.Builder(sink).setFragmentDurationMs(2000)
                    .setSampleCopyingEnabled(true).build()
                muxer = output
                var video = false
                var audio = false
                for (i in 0 until extractor.trackCount) {
                    val format = extractor.getTrackFormat(i)
                    val mime = format.getString(MediaFormat.KEY_MIME).orEmpty()
                    if (mime.startsWith("video/") && !video) {
                        require(mime == "video/avc" && (!format.containsKey(MediaFormat.KEY_ROTATION) ||
                            format.getInteger(MediaFormat.KEY_ROTATION) == 0)) { "HLS sharing requires an unrotated AVC video." }
                        video = true
                    } else if (mime.startsWith("audio/") && !audio) {
                        require(mime == "audio/mp4a-latm") { "HLS sharing requires AAC audio." }
                        audio = true
                    } else continue
                    tracks[i] = output.addTrack(MediaFormatUtil.createFormatFromMediaFormat(format))
                    extractor.selectTrack(i)
                }
                require(video) { "This file has no supported video track." }
                extractor.seekTo(positionMs.coerceAtLeast(0) * 1000, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
                relay.start()
                val buffer = ByteBuffer.allocateDirect(4 * 1024 * 1024)
                val lastTrackTime = mutableMapOf<Int, Long>()
                var firstTime = -1L
                var scheduledMs = SystemClock.elapsedRealtime()
                var previousUs = 0L
                var lastFragmentEnd = 0L
                var uploadedInit = false
                var published = false
                var heartbeat = SystemClock.elapsedRealtime()
                while (token == operation) {
                    if (!playing) {
                        delay(250)
                        if (SystemClock.elapsedRealtime() - heartbeat >= 10000) {
                            relay.heartbeat()
                            heartbeat = SystemClock.elapsedRealtime()
                        }
                        scheduledMs = SystemClock.elapsedRealtime()
                        continue
                    }
                    val track = extractor.sampleTrackIndex
                    if (track < 0) break
                    val time = extractor.sampleTime
                    require(time >= 0 && time >= (lastTrackTime[track] ?: 0L)) { "HLS sharing cannot mux reordered video frames." }
                    require(extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_ENCRYPTED == 0) { "Protected media cannot be shared." }
                    if (firstTime < 0) firstTime = time
                    val elapsed = (time - firstTime).coerceAtLeast(0L)
                    scheduledMs += ((elapsed - previousUs).coerceAtLeast(0L) / 1000.0 / rate).toLong()
                    previousUs = maxOf(previousUs, elapsed)
                    val wait = scheduledMs - SystemClock.elapsedRealtime()
                    if (wait > 0) delay(wait.coerceAtMost(1000))
                    if (token != operation) break
                    lastTrackTime[track] = time
                    buffer.clear()
                    val size = extractor.readSampleData(buffer, 0)
                    require(size in 1..buffer.capacity()) { "The video sample is too large." }
                    buffer.position(0)
                    buffer.limit(size)
                    sink.sampleTimeUs = elapsed
                    val flags = if (extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0) C.BUFFER_FLAG_KEY_FRAME else 0
                    output.writeSampleData(requireNotNull(tracks[track]), buffer, BufferInfo(elapsed, size, flags))
                    if (!uploadedInit) sink.initialization?.let { relay.initialize(it); uploadedInit = true }
                    while (sink.fragments.isNotEmpty()) {
                        val fragment = sink.fragments.removeFirst()
                        val duration = (fragment.endUs - lastFragmentEnd) / 1_000_000.0
                        lastFragmentEnd = fragment.endUs
                        if (relay.segment(fragment.bytes, duration) && !published) {
                            published = true
                            val path = requireNotNull(relay.masterPath)
                            master = path
                            withContext(Dispatchers.Main.immediate) {
                                if (token == operation) {
                                    mutableState.value = RelayPublisherState(publishing = true)
                                    onReady(path)
                                }
                            }
                        }
                    }
                    extractor.advance()
                }
                if (token == operation) error("The local video ended. HLS sharing stopped.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                withContext(Dispatchers.Main.immediate) {
                    if (token == operation) {
                        operation++
                        mutableState.value = RelayPublisherState(error = e.message ?: "HLS sharing failed.")
                    }
                }
            } finally {
                runCatching { muxer?.close() }
                extractor.release()
                withContext(NonCancellable) { relay.close() }
            }
        }
    }

    fun stop() {
        operation++
        job?.cancel()
        job = null
        master = null
        digest = null
        observed = false
        mutableState.value = RelayPublisherState()
    }

    fun failed(message: String) {
        stop()
        mutableState.value = RelayPublisherState(error = message)
    }
}
