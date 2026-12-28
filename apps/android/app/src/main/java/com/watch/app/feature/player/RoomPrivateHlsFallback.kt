package com.watch.app.feature.player

import com.watch.app.BuildConfig
import com.watch.app.core.network.ApiVersionRoutes
import java.net.URI

private const val UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
private val roomMaster = Regex("^(?:${ApiVersionRoutes.API_VERSION_PREFIX})?/room-media/($UUID_PATTERN)/($UUID_PATTERN)/hls/master\\.m3u8$", RegexOption.IGNORE_CASE)

/** Resolve only the original file belonging to this room's authorized HLS master. */
internal fun roomPrivateHlsOriginalUrl(source: String?, roomId: String): String? {
    return try {
        val uri = URI(source ?: return null)
        val origin = URI(BuildConfig.DEFAULT_API_ORIGIN)
        if (!uri.scheme.equals(origin.scheme, true) || !uri.host.equals(origin.host, true) || uri.port != origin.port ||
            uri.rawUserInfo != null || uri.rawQuery != null || uri.rawFragment != null) return null
        val match = roomMaster.matchEntire(uri.rawPath.orEmpty()) ?: return null
        if (!match.groupValues[1].equals(roomId, true)) return null
        val prefix = uri.rawPath.substringBefore("/room-media/")
        uri.resolve("$prefix/room-media/${roomId.lowercase()}/${match.groupValues[2].lowercase()}/playback").toString()
    } catch (_: Exception) { null }
}
