package com.watch.app.feature.player.relay

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.net.Uri

/** Converts a decoded mono/stereo PCM track to AAC without retaining the full audio file. */
internal class RelayAudioTrack(context: Context, uri: Uri, index: Int, originUs: Long) :
    RelayCodecTrack(context, uri, index, originUs) {
    private val info = MediaCodec.BufferInfo()
    private var sampleRate = 0
    private var channels = 0
    private var pendingIndex = -1
    private var pendingOffset = 0
    private var pendingSize = 0
    private var pendingTime = 0L
    private var pendingEos = false
    private var encoderInputEnded = false

    override fun configure(format: MediaFormat) {
        val mime = requireNotNull(format.getString(MediaFormat.KEY_MIME))
        sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        require(sampleRate in 8000..96000 && channels in 1..2) {
            "HLS transcoding supports mono and stereo audio at 8–96 kHz."
        }
        val target = MediaFormat.createAudioFormat("audio/mp4a-latm", sampleRate, channels).apply {
            setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            setInteger(MediaFormat.KEY_BIT_RATE, if (channels == 1) 96_000 else 160_000)
        }
        encoder = MediaCodec.createEncoderByType("audio/mp4a-latm")
        encoder.configure(target, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
        encoder.start()
        decoder = MediaCodec.createDecoderByType(mime)
        decoder.configure(format, null, null, 0)
        decoder.start()
    }

    override fun transferDecoded(): Boolean {
        if (encoderInputEnded) return false
        if (pendingIndex < 0 && !decoderEnded) {
            val index = decoder.dequeueOutputBuffer(info, 0)
            if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                val format = decoder.outputFormat
                require(format.getInteger(MediaFormat.KEY_SAMPLE_RATE) == sampleRate &&
                    format.getInteger(MediaFormat.KEY_CHANNEL_COUNT) == channels &&
                    (!format.containsKey(MediaFormat.KEY_PCM_ENCODING) ||
                        format.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_16BIT)) {
                    "The audio decoder returned an unsupported PCM format."
                }
                return true
            }
            if (index < 0) return false
            pendingIndex = index
            pendingOffset = info.offset
            pendingSize = info.size
            pendingTime = info.presentationTimeUs
            pendingEos = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
            val frameSize = channels * 2
            require(pendingSize % frameSize == 0) { "Invalid decoded audio frame." }
            if (pendingTime < originUs && pendingSize > 0) {
                val frames = ((originUs - pendingTime) * sampleRate / 1_000_000).coerceAtMost((pendingSize / frameSize).toLong())
                val skipped = frames.toInt() * frameSize
                pendingOffset += skipped
                pendingSize -= skipped
                pendingTime += frames * 1_000_000 / sampleRate
            }
        }
        if (pendingIndex >= 0 && pendingSize == 0) {
            decoder.releaseOutputBuffer(pendingIndex, false)
            pendingIndex = -1
            if (pendingEos) decoderEnded = true
            return true
        }
        if (pendingIndex >= 0 || decoderEnded) {
            val input = encoder.dequeueInputBuffer(0)
            if (input < 0) return false
            val target = requireNotNull(encoder.getInputBuffer(input))
            target.clear()
            if (decoderEnded && pendingIndex < 0) {
                encoder.queueInputBuffer(input, 0, 0, pendingTime, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                encoderInputEnded = true
                return true
            }
            val frameSize = channels * 2
            val count = minOf(pendingSize, target.remaining() / frameSize * frameSize)
            require(count > 0) { "The audio encoder buffer is too small." }
            val source = requireNotNull(decoder.getOutputBuffer(pendingIndex)).duplicate()
            source.position(pendingOffset)
            source.limit(pendingOffset + count)
            target.put(source)
            encoder.queueInputBuffer(input, 0, count, pendingTime, 0)
            pendingOffset += count
            pendingSize -= count
            pendingTime += (count / frameSize).toLong() * 1_000_000 / sampleRate
            return true
        }
        return false
    }
}
