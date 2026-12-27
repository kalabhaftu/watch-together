package com.watch.app.feature.player

import androidx.media3.common.C
import androidx.media3.common.Player
import com.watch.app.BuildConfig
import java.net.URI

private const val UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
private val mediaMasterPath = Regex(
    "^/(?:media-library/$UUID_PATTERN|room-media/$UUID_PATTERN/$UUID_PATTERN)/hls/master\\.m3u8$",
    RegexOption.IGNORE_CASE,
)

/** Only offer audio-only mode for Watch's own HLS masters. */
internal fun isWatchHlsMaster(source: String?): Boolean = try {
    val uri = URI(source ?: "")
    val origin = URI(BuildConfig.DEFAULT_API_ORIGIN)
    uri.scheme.equals(origin.scheme, ignoreCase = true) &&
        uri.host.equals(origin.host, ignoreCase = true) && uri.port == origin.port &&
        uri.rawUserInfo == null && uri.rawQuery == null && uri.rawFragment == null &&
        mediaMasterPath.matches(uri.rawPath.orEmpty())
} catch (_: IllegalArgumentException) {
    false
} catch (_: java.net.URISyntaxException) {
    false
}

internal fun setPlaybackAudioOnly(player: Player, enabled: Boolean) {
    player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
        .setTrackTypeDisabled(C.TRACK_TYPE_VIDEO, enabled)
        .build()
}
