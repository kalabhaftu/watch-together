package com.watch.app.feature.player

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import java.util.Locale

data class AudioTrackOption(
    val groupIndex: Int,
    val trackIndices: List<Int>,
    val label: String,
    val selected: Boolean,
)

/** Keep adaptive formats for the same audio language together when selecting a track. */
internal fun playbackAudioTracks(tracks: Tracks): List<AudioTrackOption> {
    val options = mutableListOf<AudioTrackOption>()
    tracks.groups.forEachIndexed { groupIndex, group ->
        if (group.type != C.TRACK_TYPE_AUDIO) return@forEachIndexed
        val formats = (0 until group.length).filter { group.isTrackSupported(it) }
            .groupBy { index ->
                val format = group.getTrackFormat(index)
                format.language to format.label
            }
        formats.forEach { (metadata, indices) ->
            val (language, title) = metadata
            val languageName = language?.takeUnless { it == "und" || it.isBlank() }?.let {
                Locale.forLanguageTag(it).getDisplayName(Locale.getDefault()).ifBlank { it }
            }
            val label = listOfNotNull(title?.takeIf { it.isNotBlank() }, languageName)
                .distinct().joinToString(" · ").ifBlank { "Track " + (options.size + 1) }
            options += AudioTrackOption(groupIndex, indices, label, indices.any { group.isTrackSelected(it) })
        }
    }
    val labelCounts = options.groupingBy { it.label }.eachCount()
    val occurrences = mutableMapOf<String, Int>()
    return options.map { option ->
        if (labelCounts[option.label] == 1) option else {
            val number = (occurrences[option.label] ?: 0) + 1
            occurrences[option.label] = number
            option.copy(label = option.label + " (" + number + ")")
        }
    }
}

@OptIn(UnstableApi::class)
internal fun hasManualAudioSelection(player: Player): Boolean =
    player.trackSelectionParameters.overrides.keys.any { it.type == C.TRACK_TYPE_AUDIO }

internal fun selectPlaybackAudioTrack(player: Player, option: AudioTrackOption?) {
    val parameters = player.trackSelectionParameters.buildUpon().clearOverridesOfType(C.TRACK_TYPE_AUDIO)
    if (option != null) {
        val current = playbackAudioTracks(player.currentTracks).firstOrNull {
            it.groupIndex == option.groupIndex && it.trackIndices == option.trackIndices && it.label == option.label
        } ?: return
        val group = player.currentTracks.groups.getOrNull(current.groupIndex) ?: return
        parameters.setOverrideForType(TrackSelectionOverride(group.mediaTrackGroup, current.trackIndices))
    }
    player.trackSelectionParameters = parameters.build()
}
