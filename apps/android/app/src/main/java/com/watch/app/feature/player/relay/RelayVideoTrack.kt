package com.watch.app.feature.player.relay

import android.content.Context
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.net.Uri
import android.os.Build
import android.view.Surface
import kotlin.math.min
import kotlin.math.roundToInt

/** Decodes to the encoder surface, keeping presentation timestamps from the source. */
internal class RelayVideoTrack(context: Context, uri: Uri, index: Int, originUs: Long) :
    RelayCodecTrack(context, uri, index, originUs) {
    private var surface: Surface? = null
    private val info = MediaCodec.BufferInfo()
    private var lastRenderedUs = Long.MIN_VALUE
    private var frameIntervalUs = 33_333L

    override fun configure(format: MediaFormat) {
        val mime = requireNotNull(format.getString(MediaFormat.KEY_MIME))
        var width = format.getInteger(MediaFormat.KEY_WIDTH)
        var height = format.getInteger(MediaFormat.KEY_HEIGHT)
        require(width in 2..8192 && height in 2..8192) { "Unsupported video dimensions." }
        val rotation = if (format.containsKey(MediaFormat.KEY_ROTATION)) format.getInteger(MediaFormat.KEY_ROTATION) else 0
        if (rotation == 90 || rotation == 270) { val oldWidth = width; width = height; height = oldWidth }
        val scale = min(1.0, min(1920.0 / width, 1080.0 / height))
        width = ((width * scale).roundToInt() / 2 * 2).coerceAtLeast(2)
        height = ((height * scale).roundToInt() / 2 * 2).coerceAtLeast(2)
        val sourceFps = if (format.containsKey(MediaFormat.KEY_FRAME_RATE)) {
            runCatching { format.getInteger(MediaFormat.KEY_FRAME_RATE).toFloat() }
                .getOrElse { runCatching { format.getFloat(MediaFormat.KEY_FRAME_RATE) }.getOrDefault(30f) }
        } else 30f
        val fps = (if (sourceFps.isFinite()) sourceFps.roundToInt() else 30).coerceIn(1, 30)
        frameIntervalUs = 1_000_000L / fps
        val target = MediaFormat.createVideoFormat("video/avc", width, height).apply {
            setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
            setInteger(MediaFormat.KEY_BIT_RATE, (width.toLong() * height * 3 / 2).coerceIn(500_000, 3_000_000).toInt())
            setInteger(MediaFormat.KEY_FRAME_RATE, fps)
            setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
            if (Build.VERSION.SDK_INT >= 29) setInteger(MediaFormat.KEY_MAX_B_FRAMES, 0)
        }
        encoder = MediaCodec.createEncoderByType("video/avc")
        encoder.configure(target, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
        val inputSurface = encoder.createInputSurface()
        surface = inputSurface
        encoder.start()
        decoder = MediaCodec.createDecoderByType(mime)
        decoder.configure(format, inputSurface, null, 0)
        decoder.start()
    }

    override fun transferDecoded(): Boolean {
        if (decoderEnded) return false
        val index = decoder.dequeueOutputBuffer(info, 0)
        if (index < 0) return index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED
        val time = info.presentationTimeUs
        val render = info.size > 0 && time >= originUs &&
            (lastRenderedUs == Long.MIN_VALUE || time - lastRenderedUs >= frameIntervalUs * 9 / 10)
        decoder.releaseOutputBuffer(index, render)
        if (render) lastRenderedUs = time
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) {
            decoderEnded = true
            encoder.signalEndOfInputStream()
        }
        return true
    }

    override fun close() {
        super.close()
        surface?.release()
        surface = null
    }
}
