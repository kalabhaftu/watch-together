package com.watch.app.feature.player

import android.net.Uri
import com.watch.app.core.network.WatchHttpClient

private const val RELAY_UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
private val relayMaster = Regex("/api/room-hls/($RELAY_UUID)/($RELAY_UUID)/master\\.m3u8")

/** Resolve Web's relay URL to the authenticated API without trusting the supplied origin. */
internal suspend fun resolveRoomHlsRelay(raw: String, roomId: String, http: WatchHttpClient): String? {
    val uri = runCatching { Uri.parse(raw) }.getOrNull() ?: return null
    if (uri.scheme != null || uri.authority != null || uri.query != null || uri.fragment != null) return null
    val match = relayMaster.matchEntire(uri.encodedPath.orEmpty()) ?: return null
    if (!match.groupValues[1].equals(roomId, true)) return null
    return http.url("/rooms/${roomId.lowercase()}/hls-relay/${match.groupValues[2]}/master.m3u8")
}
