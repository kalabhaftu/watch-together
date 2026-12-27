package com.watch.app.feature.rooms

internal data class RoomExampleSource(val title: String, val format: String, val url: String)

/** Match the examples offered by the Web room source form. */
internal val roomExampleSources = listOf(
    RoomExampleSource("Charge", "WebM", "https://upload.wikimedia.org/wikipedia/commons/7/7a/Charge_-_Blender_Open_Movie-full_movie.webm"),
    RoomExampleSource("Spring", "WebM", "https://upload.wikimedia.org/wikipedia/commons/a/a5/Spring_-_Blender_Open_Movie.webm"),
    RoomExampleSource("HLS sample stream", "HLS", "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"),
)
