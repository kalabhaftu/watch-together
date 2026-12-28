package com.watch.app.feature.player.relay

import android.content.Context
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.SystemClock
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.nio.ByteBuffer
import java.time.Instant
import kotlin.math.abs

internal data class RelayPublisherState(val starting: Boolean = false, val publishing: Boolean = false, val error: String? = null)

/** Publishes copied or native-codec samples through the bounded room HLS relay. */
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
    @Volatile private var sourceOffsetMs = 0L
    private var digest: String? = null
    private var sourceUri: Uri? = null
    @Volatile private var forceTranscode = false
    private var observed = false
    private var replacingPath: String? = null
    private var anchorRevision = -1
    private var anchorPosition = 0.0
    private var anchorWall = 0L
    private var anchorPlaying = false
    private var anchorRate = 1.0

    private fun currentPosition(snapshot: PlaybackSnapshot): Double {
        val age = runCatching { System.currentTimeMillis() - Instant.parse(snapshot.updatedAt).toEpochMilli() }
            .getOrDefault(0L).coerceIn(0L, 60000L)
        return snapshot.positionMs.toDouble() + if (snapshot.isPlaying) age * snapshot.playbackRate else 0.0
    }

    /** A seek creates a new relay at the corresponding position in the original file. */
    fun update(snapshot: PlaybackSnapshot?) {
        val path = master
        if (path != null && snapshot?.source?.url == path) {
            val now = SystemClock.elapsedRealtime()
            val position = currentPosition(snapshot)
            val expected = anchorPosition + if (anchorPlaying) (now - anchorWall) * anchorRate else 0.0
            if (observed && snapshot.revision != anchorRevision && abs(position - expected) > 3000) {
                val uri = sourceUri
                val sourceDigest = digest
                if (uri != null && sourceDigest != null) {
                    val target = (sourceOffsetMs + position.toLong()).coerceAtLeast(0)
                    val transcode = forceTranscode
                    stop()
                    begin(uri, sourceDigest, target, transcode, path, snapshot.isPlaying, snapshot.playbackRate)
                    return
                }
            }
            observed = true
            replacingPath = null
            playing = snapshot.isPlaying
            rate = snapshot.playbackRate.coerceIn(0.25, 2.0)
            if (snapshot.revision != anchorRevision) {
                anchorRevision = snapshot.revision
                anchorPosition = position
                anchorWall = now
                anchorPlaying = playing
                anchorRate = rate
            }
        } else if (replacingPath != null && snapshot != null && snapshot.source.url == replacingPath) {
            playing = snapshot.isPlaying
            rate = snapshot.playbackRate.coerceIn(0.25, 2.0)
        } else if (observed || (snapshot?.source?.fingerprint?.digestHex != digest && job != null)) {
            stop()
        }
    }

    fun start(uri: Uri, snapshot: PlaybackSnapshot, positionMs: Long, transcode: Boolean = false) {
        val fingerprint = snapshot.source.fingerprint?.digestHex ?: return
        if (uri.scheme != "content" || snapshot.source.kind != "local-file" || !snapshot.isPlaying) return
        stop()
        begin(uri, fingerprint, positionMs, transcode, null, true, snapshot.playbackRate)
    }

    private fun begin(
        uri: Uri, fingerprint: String, positionMs: Long, transcode: Boolean,
        previousPath: String?, isPlaying: Boolean, playbackRate: Double,
    ) {
        digest = fingerprint
        sourceUri = uri
        sourceOffsetMs = positionMs.coerceAtLeast(0)
        forceTranscode = transcode
        replacingPath = previousPath
        playing = isPlaying
        rate = playbackRate.coerceIn(0.25, 2.0)
        val token = ++operation
        mutableState.value = RelayPublisherState(starting = true)
        job = worker.launch {
            val relay = RoomHlsRelay(http, roomId)
            val output = RelayOutput(relay, { playing }, { rate }) { path ->
                withContext(Dispatchers.Main.immediate) {
                    if (token == operation) {
                        master = path
                        mutableState.value = RelayPublisherState(publishing = true)
                        onReady(path)
                    }
                }
            }
            try {
                val transcoder = RelayTranscoder(context, uri)
                val convert = transcode || transcoder.needsTranscode()
                if (convert) forceTranscode = true
                relay.start()
                if (convert) {
                    transcoder.stream(positionMs, output::configure) { track, sample ->
                        output.write(track, sample.buffer(), sample.timeUs, sample.keyFrame)
                    }
                } else {
                    copySamples(uri, positionMs, output) { offset ->
                        if (operation == token) sourceOffsetMs = offset
                    }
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
                output.close()
                withContext(NonCancellable) { relay.close() }
            }
        }
    }

    private suspend fun copySamples(uri: Uri, positionMs: Long, output: RelayOutput, onOrigin: (Long) -> Unit) {
        val extractor = MediaExtractor()
        try {
            extractor.setDataSource(context, uri, null)
            val selected = mutableListOf<Int>()
            var video = false
            var audio = false
            for (i in 0 until extractor.trackCount) {
                val mime = extractor.getTrackFormat(i).getString(MediaFormat.KEY_MIME).orEmpty()
                if (mime.startsWith("video/") && !video) { video = true }
                else if (mime.startsWith("audio/") && !audio) { audio = true }
                else continue
                selected += i
                extractor.selectTrack(i)
            }
            require(video) { "This file has no supported video track." }
            output.configure(selected.map(extractor::getTrackFormat))
            extractor.seekTo(positionMs.coerceIn(0, Long.MAX_VALUE / 1000) * 1000, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
            val buffer = ByteBuffer.allocateDirect(4 * 1024 * 1024)
            val lastTimes = mutableMapOf<Int, Long>()
            var origin = -1L
            while (extractor.sampleTrackIndex >= 0) {
                currentCoroutineContext().ensureActive()
                val track = extractor.sampleTrackIndex
                val time = extractor.sampleTime
                require(time >= 0 && time >= (lastTimes[track] ?: 0L)) {
                    "This video has reordered frames. Try transcoding it through the relay."
                }
                require(extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_ENCRYPTED == 0) { "Protected media cannot be shared." }
                if (origin < 0) {
                    origin = time
                    onOrigin(time / 1000)
                }
                lastTimes[track] = time
                buffer.clear()
                val size = extractor.readSampleData(buffer, 0)
                require(size in 1..buffer.capacity()) { "The video sample is too large." }
                buffer.position(0)
                buffer.limit(size)
                output.write(selected.indexOf(track), buffer, (time - origin).coerceAtLeast(0),
                    extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0)
                extractor.advance()
            }
        } finally {
            extractor.release()
        }
    }

    fun stop() {
        operation++
        job?.cancel()
        job = null
        master = null
        digest = null
        sourceUri = null
        replacingPath = null
        observed = false
        anchorRevision = -1
        mutableState.value = RelayPublisherState()
    }

    fun failed(message: String) {
        stop()
        mutableState.value = RelayPublisherState(error = message)
    }
}
