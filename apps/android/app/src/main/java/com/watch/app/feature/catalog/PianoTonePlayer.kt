package com.watch.app.feature.catalog

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.LruCache
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.sin

private const val PIANO_SAMPLE_RATE = 22050
private val toneCache = LruCache<Int, ShortArray>(12)
private val voices = Semaphore(12)

/** Plays a bounded, locally synthesized piano note without microphone access. */
internal suspend fun playPianoTone(pitch: Int) {
    if (pitch !in 21..108 || !voices.tryAcquire()) return
    try {
        val samples = withContext(Dispatchers.Default) {
            synchronized(toneCache) { toneCache.get(pitch) } ?: synthesizePianoTone(pitch).also {
                synchronized(toneCache) { toneCache.put(pitch, it) }
            }
        }
        withContext(Dispatchers.IO) {
            var track: AudioTrack? = null
            try {
                track = AudioTrack.Builder()
                    .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    .setAudioFormat(AudioFormat.Builder().setSampleRate(PIANO_SAMPLE_RATE)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(samples.size * 2).build()
                if (track.write(samples, 0, samples.size) != samples.size) return@withContext
                track.play()
                delay(samples.size * 1000L / PIANO_SAMPLE_RATE + 50)
            } finally {
                track?.release()
            }
        }
    } catch (e: CancellationException) {
        throw e
    } catch (_: RuntimeException) {
        // Audio output may be unavailable on the device.
    } finally {
        voices.release()
    }
}

private fun synthesizePianoTone(pitch: Int): ShortArray {
    val frequency = 440.0 * 2.0.pow((pitch - 69) / 12.0)
    val decay = 2.3 * 2.0.pow((60 - pitch) / 36.0)
    val samples = FloatArray((decay * PIANO_SAMPLE_RATE).toInt())
    val partials = listOf(
        Triple(1.0, .115, decay), Triple(1.002, .036, decay * .86),
        Triple(2.001, .056, decay * .54), Triple(3.005, .027, decay * .33),
        Triple(4.014, .012, .19), Triple(6.04, .008, .07),
    )
    partials.forEach { (ratio, level, duration) ->
        if (frequency * ratio >= PIANO_SAMPLE_RATE / 2.0) return@forEach
        val count = (duration * PIANO_SAMPLE_RATE).toInt().coerceAtMost(samples.size)
        val angularStep = 2.0 * PI * frequency * ratio / PIANO_SAMPLE_RATE
        val envelopeStep = exp(-9.0 / count)
        var envelope = level
        for (i in 0 until count) {
            val attack = (i / (PIANO_SAMPLE_RATE * .005)).coerceAtMost(1.0)
            samples[i] += (sin(angularStep * i) * envelope * attack).toFloat()
            envelope *= envelopeStep
        }
    }
    return ShortArray(samples.size) { (samples[it] * Short.MAX_VALUE).toInt().coerceIn(-32768, 32767).toShort() }
}
