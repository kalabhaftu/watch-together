package com.watch.app.feature.player

import kotlinx.serialization.Serializable

@Serializable
internal data class SubtitleImportSelection(val fileId: Int, val token: String)

internal fun SubtitleSearchItem.importSelection(): SubtitleImportSelection {
    val file = files.singleOrNull()?.takeIf { it.part == 1 } ?: error("This subtitle has multiple parts.")
    return SubtitleImportSelection(file.id, downloadToken ?: error("Subtitle downloads are unavailable."))
}
