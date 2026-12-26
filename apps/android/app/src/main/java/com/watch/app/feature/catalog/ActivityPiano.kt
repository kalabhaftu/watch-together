package com.watch.app.feature.catalog

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.watch.app.core.design.WatchSecondaryButton
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put
import kotlin.math.PI
import kotlin.math.pow
import kotlin.math.sin

/** Short local tones for the shared piano, without microphone access. */
private suspend fun playNote(pitch: Int) = withContext(Dispatchers.IO) {
    if (pitch !in 48..84) return@withContext
    val rate = 22050
    val frequency = 440.0 * 2.0.pow((pitch - 69) / 12.0)
    val data = ShortArray(rate / 3) { i ->
        val envelope = (1.0 - i.toDouble() / (rate / 3)).coerceIn(0.0, 1.0)
        (sin(2.0 * PI * frequency * i / rate) * 4500 * envelope).toInt().toShort()
    }
    var track: AudioTrack? = null
    try {
        track = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(rate).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(data.size * 2).build()
        track.write(data, 0, data.size)
        track.play()
        delay(400)
    } catch (_: Exception) {
        // Audio output can be unavailable on a device.
    } finally {
        track?.release()
    }
}

@Composable
internal fun PianoBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    val scope = rememberCoroutineScope()
    var lastSequence by remember(session.id) { mutableStateOf<Long?>(null) }
    val notes = state.objects("notes")
    LaunchedEffect(session.id, notes) {
        val newest = (state["note"] as? JsonObject)?.text("sequence")?.toLongOrNull() ?: 0L
        val previous = lastSequence
        if (previous != null) notes.filter {
            (it.text("sequence")?.toLongOrNull() ?: 0L) > previous && it.text("playerId") != session.viewerId
        }.forEach { note -> note.text("pitch")?.toIntOrNull()?.let { playNote(it) } }
        lastSequence = newest
    }
    Row(Modifier.horizontalScroll(rememberScrollState())) {
        (60..84).forEach { pitch ->
            WatchSecondaryButton(pitch.toString(), {
                command(activityCommand("note") { put("pitch", pitch) })
                scope.launch { playNote(pitch) }
            }, enabled = !disabled)
        }
    }
}
