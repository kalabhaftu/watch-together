package com.watch.app.core.contracts

/** Matches the room playback contract. Device paths must never be sent as names. */
internal fun readLocalFileName(value: String): String? {
    if (value.isBlank() || value == "." || value == ".." ||
        value.codePointCount(0, value.length) > 255 ||
        value.any { it == '/' || it == '\\' || it.code < 32 || it.code == 127 }
    ) return null
    return value
}
