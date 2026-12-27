package com.watch.app.feature.player

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Converts a user-selected SRT/VTT file to the API's bounded, text-only WebVTT subset. */
internal object SharedSubtitleFile {
    data class Selected(val name: String, val content: String)
    const val MAX_FILE_BYTES = 5 * 1024 * 1024
    const val MAX_TRACK_BYTES = 512 * 1024
    const val MAX_TRACKS = 8
    private val languagePattern = Regex("^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,4}$", RegexOption.IGNORE_CASE)
    private val timingPattern = Regex("^(\\S+)\\s+-->\\s+(\\S+)(?:\\s+([A-Za-z0-9_.,:% -]{1,200}))?$")
    private val timestampPattern = Regex("^(?:(\\d{2,}):)?(\\d{2}):(\\d{2})\\.(\\d{3})$")
    private val control = Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]")
    private val labelControl = Regex("[\\u0000-\\u001F\\u007F]")

    fun language(value: String): String {
        val normalized = value.trim().lowercase()
        require(normalized.length <= 35 && languagePattern.matches(normalized)) { "Enter a valid language code, such as en or en-US." }
        return normalized
    }

    fun label(value: String): String {
        val normalized = value.trim()
        require(normalized.isNotEmpty() && normalized.length <= 64 && !labelControl.containsMatchIn(normalized)) {
            "Enter a track label of at most 64 characters."
        }
        return normalized
    }

    suspend fun read(context: Context, uri: Uri): Selected = withContext(Dispatchers.IO) {
        require(uri.scheme == "content") { "Choose a subtitle document." }
        val resolver = context.contentResolver
        val name = resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
            if (it.moveToFirst()) it.getString(0) else null
        } ?: error("Could not determine the subtitle filename.")
        val extension = name.substringAfterLast('.', "").lowercase()
        require(extension == "srt" || extension == "vtt") { "Choose an SRT or VTT file." }
        val bytes = resolver.openInputStream(uri)?.use { readBoundedSubtitle(it, MAX_FILE_BYTES) }
            ?: error("Could not read the subtitle file.")
        val normalized = bytes.toString(Charsets.UTF_8).removePrefix("\uFEFF")
            .replace("\r\n", "\n").replace('\r', '\n').trim()
        val content = if (extension == "srt") {
            "WEBVTT\n\n" + Regex("(\\d{2,}:\\d{2}:\\d{2}),(\\d{3})").replace(normalized, "$1.$2")
        } else normalized
        Selected(name, validate(content))
    }

    private fun timestamp(value: String): Long? {
        val match = timestampPattern.matchEntire(value) ?: return null
        val hours = match.groupValues[1].ifEmpty { "0" }.toLongOrNull() ?: return null
        val minutes = match.groupValues[2].toLongOrNull() ?: return null
        val seconds = match.groupValues[3].toLongOrNull() ?: return null
        val millis = match.groupValues[4].toLongOrNull() ?: return null
        if (hours > 9999 || minutes > 59 || seconds > 59) return null
        return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis
    }

    internal fun validate(content: String): String {
        require(content.toByteArray(Charsets.UTF_8).size <= MAX_TRACK_BYTES) { "The converted track exceeds 512 KiB." }
        require(Regex("^WEBVTT(?:[ \\t][^\\n]*)?\\n\\n").containsMatchIn(content) && !control.containsMatchIn(content)) {
            "Use a plain-text WebVTT header and cues."
        }
        val lines = content.lines()
        var index = 2
        var cues = 0
        while (index < lines.size) {
            while (index < lines.size && lines[index].isEmpty()) index++
            if (index >= lines.size) break
            var timing = lines[index++]
            if (!timing.contains("-->")) {
                require(timing.length <= 160 && !timing.contains('<') && !timing.contains('>') && index < lines.size) { "Invalid subtitle cue." }
                timing = lines[index++]
            }
            val match = timingPattern.matchEntire(timing) ?: error("Invalid subtitle cue timing.")
            val start = timestamp(match.groupValues[1]) ?: error("Invalid subtitle cue timing.")
            val end = timestamp(match.groupValues[2]) ?: error("Invalid subtitle cue timing.")
            require(end > start) { "Subtitle cue end must follow its start." }
            var payload = false
            while (index < lines.size && lines[index].isNotEmpty()) {
                val line = lines[index++]
                require(line.length <= 4096 && '<' !in line && '>' !in line) { "Subtitle cues must contain plain text." }
                if (line.isNotBlank()) payload = true
            }
            require(payload && ++cues <= 20_000) { "Invalid subtitle cue text or too many cues." }
        }
        require(cues > 0) { "This subtitle file does not contain readable cues." }
        return "$content\n"
    }
}
