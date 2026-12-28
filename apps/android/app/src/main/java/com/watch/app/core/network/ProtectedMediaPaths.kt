package com.watch.app.core.network

private const val UUID_PATH = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
private val roomHlsPath = Regex(
    "(?:${ApiVersionRoutes.API_VERSION_PREFIX})?/rooms/$UUID_PATH/hls-relay/$UUID_PATH/" +
        "(?:master\\.m3u8|playlist-[1-9]\\d{0,3}\\.m3u8|(?:init-[1-9]\\d{0,3}|segment-[1-9]\\d{0,3}-\\d{1,12})\\.m4s)",
)

internal fun isProtectedRoomHlsPath(path: String): Boolean = roomHlsPath.matches(path)
