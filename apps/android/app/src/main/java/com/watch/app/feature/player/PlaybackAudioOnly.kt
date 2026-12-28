package com.watch.app.feature.player

import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.hls.HlsManifest
import com.watch.app.BuildConfig
import com.watch.app.core.network.ApiVersionRoutes
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.net.URI

private const val UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
private val masterPath = Regex("^(?:${ApiVersionRoutes.API_VERSION_PREFIX})?/(?:media-library/$UUID_PATTERN|room-media/$UUID_PATTERN/$UUID_PATTERN)/hls/master\\.m3u8$", RegexOption.IGNORE_CASE)
private val audioPath = Regex("^(?:144p|240p|360p|480p|720p|1080p)/audio_([0-3])\\.m3u8$")

internal data class AudioOnlyTrack(val id: Int, val label: String, val uri: String, val formatId: String?, val formatLabel: String?)
internal data class AudioOnlyState(val tracks: List<AudioOnlyTrack> = emptyList(), val selectedId: Int? = null, val active: Boolean = false)

/** Resolve only the separate audio playlists emitted by the Watch HLS processor. */
@OptIn(UnstableApi::class)
private fun audioOnlyTracks(masterUrl: String, manifest: HlsManifest): List<AudioOnlyTrack> {
    return try {
        val master = URI(masterUrl)
        val origin = URI(BuildConfig.DEFAULT_API_ORIGIN)
        if (!master.scheme.equals(origin.scheme, true) || !master.host.equals(origin.host, true) ||
            master.port != origin.port || master.rawUserInfo != null || master.rawQuery != null ||
            master.rawFragment != null || !masterPath.matches(master.rawPath.orEmpty())) return emptyList()
        val prefix = master.rawPath.removeSuffix("master.m3u8")
        manifest.multivariantPlaylist.audios.mapNotNull { rendition ->
            val uri = URI(rendition.url.toString())
            if (!uri.scheme.equals(master.scheme, true) || !uri.host.equals(master.host, true) || uri.port != master.port ||
                uri.rawUserInfo != null || uri.rawQuery != null || uri.rawFragment != null || !uri.rawPath.orEmpty().startsWith(prefix)) return@mapNotNull null
            val match = audioPath.matchEntire(uri.rawPath.removePrefix(prefix)) ?: return@mapNotNull null
            val id = match.groupValues[1].toInt()
            AudioOnlyTrack(id, rendition.name, uri.toString(), rendition.format.id, rendition.format.label)
        }.distinctBy { it.id }
    } catch (_: Exception) { emptyList() }
}

/** Switches first-party VOD between its master and a selected audio playlist. */
@OptIn(UnstableApi::class)
internal class PlaybackAudioOnly(private val player: Player, private val onStalled: (PlaybackAudioOnly) -> Unit) {
    private val mutableState = MutableStateFlow(AudioOnlyState())
    val state = mutableState.asStateFlow()
    private var original: MediaItem? = null
    private var pendingPosition: Long? = null
    private var restoreTrack: AudioOnlyTrack? = null
    private var accountOwned = false
    private var accountFailed = false
    private val handler = Handler(Looper.getMainLooper())
    private val timeout = Runnable { if (original != null) onStalled(this) }

    fun refresh() {
        if (original != null) return
        val item = player.currentMediaItem ?: run { mutableState.value = AudioOnlyState(); return }
        val url = item.localConfiguration?.uri?.toString() ?: return
        val manifest = player.currentManifest as? HlsManifest ?: return
        val tracks = audioOnlyTracks(url, manifest)
        if (tracks.isEmpty()) {
            if (restoreTrack == null) mutableState.value = AudioOnlyState()
            return
        }
        val formats = player.currentTracks.groups.filter { it.type == C.TRACK_TYPE_AUDIO }.flatMap { group ->
            (0 until group.length).filter { group.isTrackSelected(it) }.map { group.getTrackFormat(it) }
        }
        val selected = tracks.firstOrNull { track -> formats.any { matches(it, track) } }
            ?: tracks.singleOrNull()?.takeIf { formats.isNotEmpty() }
        mutableState.value = AudioOnlyState(tracks, selected?.id, false)
        val target = restoreTrack ?: return
        val options = playbackAudioTracks(player.currentTracks)
        val option = options.firstOrNull { option ->
            val group = player.currentTracks.groups.getOrNull(option.groupIndex) ?: return@firstOrNull false
            option.trackIndices.any { matches(group.getTrackFormat(it), target) }
        } ?: return
        restoreTrack = null
        selectPlaybackAudioTrack(player, option)
    }

    /** Apply the account preference once a supported rendition is available. */
    fun applyAccountPreference(enabled: Boolean) {
        if (!enabled) {
            accountFailed = false
            if (accountOwned) exit()
            return
        }
        if (accountFailed || original != null) return
        accountOwned = true
        if (!start()) accountOwned = false
    }

    /** Prevent an unavailable rendition from being retried on every track change. */
    fun suppressAccountPreference() {
        accountFailed = true
    }

    fun enter(): Boolean {
        accountOwned = false
        return start()
    }

    private fun start(): Boolean {
        if (original != null) return true
        val item = player.currentMediaItem ?: return false
        val track = state.value.tracks.firstOrNull { it.id == state.value.selectedId } ?: return false
        original = item
        mutableState.value = state.value.copy(active = true)
        switchTo(MediaItem.fromUri(track.uri))
        return true
    }

    fun select(id: Int) {
        if (original == null || state.value.selectedId == id) return
        val track = state.value.tracks.firstOrNull { it.id == id } ?: return
        mutableState.value = state.value.copy(selectedId = id)
        switchTo(MediaItem.fromUri(track.uri))
    }

    fun exit(): Boolean {
        accountOwned = false
        val item = original ?: return false
        handler.removeCallbacks(timeout)
        restoreTrack = state.value.tracks.firstOrNull { it.id == state.value.selectedId }
        original = null
        mutableState.value = state.value.copy(active = false)
        selectPlaybackAudioTrack(player, null)
        switchTo(item)
        return true
    }

    fun onReady() {
        pendingPosition = null
        handler.removeCallbacks(timeout)
    }

    fun reset() {
        handler.removeCallbacks(timeout)
        original = null
        pendingPosition = null
        restoreTrack = null
        accountOwned = false
        accountFailed = false
        mutableState.value = AudioOnlyState()
    }

    private fun switchTo(item: MediaItem) {
        val position = pendingPosition ?: player.currentPosition.coerceAtLeast(0)
        val playing = player.playWhenReady
        val parameters = player.playbackParameters
        pendingPosition = position
        player.setMediaItem(item, position)
        player.playbackParameters = parameters
        player.prepare()
        player.playWhenReady = playing
        handler.removeCallbacks(timeout)
        if (original != null && player.playbackState != Player.STATE_READY) handler.postDelayed(timeout, 20_000)
    }

    private fun matches(format: Format, track: AudioOnlyTrack): Boolean =
        if (format.label != null && (format.label == track.formatLabel || format.label == track.label)) true
        else if (track.formatLabel != null && format.label != null) false
        else track.formatId != null && format.id == track.formatId
}
