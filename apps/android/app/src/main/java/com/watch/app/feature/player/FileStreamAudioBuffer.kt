package com.watch.app.feature.player

import android.media.AudioFormat
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.audio.TeeAudioProcessor
import io.livekit.android.audio.AudioBufferCallback
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.floor

/**
 * Bridges decoded file PCM to LiveKit's audio clock. Microphone samples are always
 * overwritten, including during pause, seek, underrun and unsupported formats.
 */
@OptIn(UnstableApi::class)
internal class FileStreamAudioBuffer : TeeAudioProcessor.AudioBufferSink, AudioBufferCallback {
    private var sampleRate = 0
    private var channels = 0
    private var samples = ShortArray(0)
    private var firstFrame = 0
    private var frameCount = 0
    private var fraction = 0.0
    private var playing = false
    private var speed = 1.0
    private var buffering = true

    @Synchronized
    fun setPlayback(isPlaying: Boolean, rate: Double, seek: Boolean) {
        if (seek || playing != isPlaying) clearFrames()
        playing = isPlaying
        speed = rate.coerceIn(0.25, 2.0)
    }

    @Synchronized
    override fun flush(sampleRateHz: Int, channelCount: Int, encoding: Int) {
        clearFrames()
        sampleRate = if (encoding == C.ENCODING_PCM_16BIT && sampleRateHz in 8000..192000) sampleRateHz else 0
        channels = channelCount.takeIf { it in 1..8 } ?: 0
        samples = if (sampleRate > 0 && channels > 0) ShortArray(sampleRate * 2 * 2) else ShortArray(0)
    }

    @Synchronized
    override fun handleBuffer(buffer: ByteBuffer) {
        if (!playing || samples.isEmpty() || channels == 0) return
        val input = buffer.duplicate().order(ByteOrder.nativeOrder())
        val capacity = samples.size / 2
        while (input.remaining() >= channels * 2) {
            if (frameCount == capacity) {
                firstFrame = (firstFrame + 1) % capacity
                frameCount--
            }
            val index = ((firstFrame + frameCount) % capacity) * 2
            val left = input.short.toInt()
            val right = if (channels > 1) input.short.toInt() else left
            var extra = 0
            for (channel in 2 until channels) extra += input.short.toInt()
            val divisor = if (channels > 2) channels - 1 else 1
            samples[index] = ((left + extra) / divisor).coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            samples[index + 1] = ((right + extra) / divisor).coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            frameCount++
        }
    }

    @Synchronized
    override fun onBuffer(
        buffer: ByteBuffer,
        audioFormat: Int,
        channelCount: Int,
        sampleRate: Int,
        bytesRead: Int,
        captureTimeNs: Long,
    ): Long {
        val output = buffer.duplicate().order(ByteOrder.nativeOrder())
        output.clear()
        val size = bytesRead.coerceIn(0, output.capacity())
        for (index in 0 until output.capacity()) output.put(index, 0)
        if (!playing || samples.isEmpty() || channelCount !in 1..2 || sampleRate <= 0 ||
            audioFormat !in setOf(AudioFormat.ENCODING_DEFAULT, AudioFormat.ENCODING_PCM_16BIT)) return captureTimeNs
        if (buffering) {
            if (frameCount < this.sampleRate / 20) return captureTimeNs
            buffering = false
        }
        val capacity = samples.size / 2
        val step = this.sampleRate.toDouble() / sampleRate * speed
        var offset = 0
        while (offset + channelCount * 2 <= size && frameCount >= 2) {
            val nextFrame = (firstFrame + 1) % capacity
            fun interpolate(channel: Int): Int {
                val a = samples[firstFrame * 2 + channel].toInt()
                val b = samples[nextFrame * 2 + channel].toInt()
                return (a + (b - a) * fraction).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
            }
            val left = interpolate(0)
            val right = interpolate(1)
            if (channelCount == 1) output.putShort(offset, ((left + right) / 2).toShort())
            else {
                output.putShort(offset, left.toShort())
                output.putShort(offset + 2, right.toShort())
            }
            offset += channelCount * 2
            fraction += step
            val consumed = floor(fraction).toInt().coerceAtMost(frameCount)
            firstFrame = (firstFrame + consumed) % capacity
            frameCount -= consumed
            fraction -= consumed
            if (frameCount < 2) fraction = 0.0
        }
        if (frameCount < 2) buffering = true
        return captureTimeNs
    }

    private fun clearFrames() {
        firstFrame = 0
        frameCount = 0
        fraction = 0.0
        buffering = true
    }
}
