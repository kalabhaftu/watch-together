package com.watch.app.feature.player

data class SubtitleCue(
    val startMs: Long,
    val endMs: Long,
    val text: String,
)

enum class SubtitleTextSize { SMALL, MEDIUM, LARGE }
enum class SubtitleAppearance { STANDARD, HIGH_CONTRAST }

object SubtitleParser {
    const val MAX_SUBTITLE_BYTES = 5 * 1024 * 1024

    fun parseToCues(fileName: String, raw: String): List<SubtitleCue> {
        val ext = fileName.trim().substringAfterLast('.', "").lowercase()
        require(ext == "srt" || ext == "vtt") { "Choose an .srt or .vtt subtitle file." }

        val normalized = raw
            .removePrefix("\uFEFF")
            .replace("\r\n", "\n")
            .replace('\r', '\n')
            .trim()
        val vtt = if (ext == "srt") {
            normalized.replace(Regex("(\\d{2,}:\\d{2}:\\d{2}),(\\d{3})"), "$1.$2")
        } else {
            require(normalized.startsWith("WEBVTT")) { "This VTT file is missing its WEBVTT header." }
            normalized
        }

        val cues = mutableListOf<SubtitleCue>()
        val blocks = vtt.split(Regex("\n{2,}"))
        for (block in blocks) {
            val lines = block.lines().map { it.trimEnd() }.filter { it.isNotEmpty() }
            if (lines.isEmpty() || lines[0].startsWith("WEBVTT") || lines[0].startsWith("NOTE")) continue
            val timingIdx = lines.indexOfFirst { it.contains("-->") }
            if (timingIdx < 0) continue
            val parts = lines[timingIdx].split("-->")
            if (parts.size != 2) continue
            val startMs = parseTimestampMs(parts[0].trim()) ?: continue
            val endToken = parts[1].trim().substringBefore(' ').substringBefore('\t')
            val endMs = parseTimestampMs(endToken) ?: continue
            if (endMs <= startMs) continue
            val text = lines.drop(timingIdx + 1)
                .joinToString("\n")
                .replace(Regex("<[^>]+>"), "")
                .trim()
            if (text.isNotEmpty()) cues.add(SubtitleCue(startMs, endMs, text))
        }
        require(cues.isNotEmpty()) { "This subtitle file does not contain readable cues." }
        return cues
    }

    fun activeTextAt(cues: List<SubtitleCue>, positionMs: Long): String? {
        if (cues.isEmpty()) return null
        return cues.firstOrNull { positionMs in it.startMs..it.endMs }?.text
    }

    private fun parseTimestampMs(token: String): Long? {
        val clean = token.replace(',', '.')
        val segs = clean.split(':')
        if (segs.size !in 2..3) return null
        val secParts = segs.last().split('.')
        val secs = secParts[0].toLongOrNull() ?: return null
        val ms = secParts.getOrNull(1)?.padEnd(3, '0')?.take(3)?.toLongOrNull() ?: 0L
        val mins = segs[segs.size - 2].toLongOrNull() ?: return null
        val hrs = if (segs.size == 3) segs[0].toLongOrNull() ?: return null else 0L
        return ((hrs * 3600L) + (mins * 60L) + secs) * 1000L + ms
    }
}
