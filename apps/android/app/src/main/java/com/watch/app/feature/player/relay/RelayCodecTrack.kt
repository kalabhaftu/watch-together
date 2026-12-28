package com.watch.app.feature.player.relay

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.nio.ByteBuffer

/** One independently decoded and encoded track. All codec calls stay on the relay worker. */
internal abstract class RelayCodecTrack(
    private val context: Context,
    private val uri: Uri,
    private val trackIndex: Int,
    protected val originUs: Long,
) {
    protected val extractor = MediaExtractor()
    protected lateinit var decoder: MediaCodec
    protected lateinit var encoder: MediaCodec
    protected var decoderEnded = false
    protected var encoderEnded = false
    private var inputEnded = false
    private val outputInfo = MediaCodec.BufferInfo()
    var outputFormat: MediaFormat? = null
        private set
    val ended get() = encoderEnded

    fun open() {
        extractor.setDataSource(context, uri, null)
        val format = extractor.getTrackFormat(trackIndex)
        extractor.selectTrack(trackIndex)
        extractor.seekTo(originUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
        configure(format)
    }

    protected abstract fun configure(format: MediaFormat)
    protected abstract fun transferDecoded(): Boolean

    protected fun feedDecoder(): Boolean {
        if (inputEnded) return false
        val index = decoder.dequeueInputBuffer(0)
        if (index < 0) return false
        val buffer = requireNotNull(decoder.getInputBuffer(index))
        buffer.clear()
        val time = extractor.sampleTime
        if (time < 0) {
            decoder.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            inputEnded = true
        } else {
            require(extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_ENCRYPTED == 0) {
                "Protected media cannot be shared."
            }
            val size = extractor.readSampleData(buffer, 0)
            require(size >= 0 && size <= buffer.capacity()) { "The media sample is too large." }
            decoder.queueInputBuffer(index, 0, size, time, 0)
            extractor.advance()
        }
        return true
    }

    fun pump(): Boolean {
        if (encoderEnded) return false
        val fed = feedDecoder()
        val transferred = transferDecoded()
        return fed || transferred
    }

    fun drain(): RelayEncodedSample? {
        if (encoderEnded) return null
        val index = encoder.dequeueOutputBuffer(outputInfo, 0)
        if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
            require(outputFormat == null) { "The encoder changed its output format." }
            outputFormat = encoder.outputFormat
            return null
        }
        if (index < 0) return null
        try {
            val flags = outputInfo.flags
            if (flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) encoderEnded = true
            if (outputInfo.size == 0 || flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) return null
            require(outputInfo.size <= 4 * 1024 * 1024) { "The encoded sample exceeds the relay limit." }
            val buffer = requireNotNull(encoder.getOutputBuffer(index)).duplicate()
            buffer.position(outputInfo.offset)
            buffer.limit(outputInfo.offset + outputInfo.size)
            val bytes = ByteArray(outputInfo.size)
            buffer.get(bytes)
            return RelayEncodedSample(this, bytes, (outputInfo.presentationTimeUs - originUs).coerceAtLeast(0),
                flags and MediaCodec.BUFFER_FLAG_KEY_FRAME != 0)
        } finally {
            encoder.releaseOutputBuffer(index, false)
        }
    }

    open fun close() {
        runCatching { if (::decoder.isInitialized) decoder.stop() }
        runCatching { if (::decoder.isInitialized) decoder.release() }
        runCatching { if (::encoder.isInitialized) encoder.stop() }
        runCatching { if (::encoder.isInitialized) encoder.release() }
        extractor.release()
    }
}

internal data class RelayEncodedSample(val track: RelayCodecTrack, val bytes: ByteArray, val timeUs: Long, val keyFrame: Boolean) {
    fun buffer(): ByteBuffer = ByteBuffer.allocateDirect(bytes.size).apply { put(bytes); flip() }
}
