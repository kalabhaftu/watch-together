package com.watch.app.feature.call

import android.media.AudioFormat
import io.livekit.android.audio.AudioBufferCallback
import io.livekit.android.audio.ScreenAudioCapturer
import io.livekit.android.room.track.LocalAudioTrack
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Applies microphone attenuation before optionally mixing shared device audio. */
internal class MicrophoneLevelInput : AudioBufferCallback {
    @Volatile private var level = 1f
    @Volatile private var screenCapture: ScreenAudioCapturer? = null
    private var track: LocalAudioTrack? = null

    fun setLevel(value: Float) {
        if (value.isFinite()) level = value.coerceIn(0f, 1f)
    }

    fun bind(next: LocalAudioTrack?) {
        if (track === next) return
        track?.setAudioBufferCallback(null)
        track = next
        next?.setAudioBufferCallback(this)
    }

    fun setScreenCapture(capture: ScreenAudioCapturer?) {
        screenCapture = capture
    }

    override fun onBuffer(
        buffer: ByteBuffer,
        audioFormat: Int,
        channelCount: Int,
        sampleRate: Int,
        bytesRead: Int,
        captureTimeNs: Long,
    ): Long {
        val gain = level
        if (gain < 1f) {
            buffer.order(ByteOrder.nativeOrder())
            val end = bytesRead.coerceIn(0, buffer.limit())
            when (audioFormat) {
                AudioFormat.ENCODING_PCM_16BIT -> {
                    var offset = 0
                    while (offset + 2 <= end) {
                        buffer.putShort(offset, (buffer.getShort(offset) * gain).toInt().toShort())
                        offset += 2
                    }
                }
                AudioFormat.ENCODING_PCM_FLOAT -> {
                    var offset = 0
                    while (offset + 4 <= end) {
                        buffer.putFloat(offset, buffer.getFloat(offset) * gain)
                        offset += 4
                    }
                }
            }
        }
        return screenCapture?.onBuffer(buffer, audioFormat, channelCount, sampleRate, bytesRead, captureTimeNs) ?: 0L
    }
}
