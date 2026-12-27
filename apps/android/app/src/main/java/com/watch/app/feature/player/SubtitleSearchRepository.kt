package com.watch.app.feature.player

import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import java.net.URLEncoder

@Serializable
internal data class SubtitleSearchFile(val id: Int, val name: String, val part: Int)

@Serializable
internal data class SubtitleSearchItem(
    val id: String,
    val language: String,
    val release: String,
    val title: String,
    val year: Int?,
    val downloadCount: Int,
    val hearingImpaired: Boolean,
    val files: List<SubtitleSearchFile>,
    val downloadToken: String?,
)

@Serializable
internal data class SubtitleSearchPage(val items: List<SubtitleSearchItem>, val page: Int, val totalPages: Int)

@Serializable
private data class SubtitleDownloadRequest(val fileId: Int, val token: String)

@Serializable
private data class SubtitleDownloadResponse(val fileId: Int, val fileName: String, val language: String, val content: String)

internal data class DownloadedSubtitle(
    val name: String,
    val language: String,
    val content: String,
    val cues: List<SubtitleCue>,
)

/** Provider access is mediated by the Watch API. Download tickets stay in memory. */
internal class SubtitleSearchRepository(private val http: WatchHttpClient) {
    private val languagePattern = Regex("[a-z]{2,3}(?:-[a-z]{2})?")
    private val ticketPattern = Regex("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]{43}")
    private val control = Regex("[\\u0000-\\u001f\\u007f]")

    private fun displayText(value: String, max: Int) =
        value.isNotEmpty() && value.length <= max && value.trim() == value && !control.containsMatchIn(value)

    suspend fun search(query: String, language: String, page: Int): SubtitleSearchPage {
        val clean = query.trim()
        require(clean.length in 2..120 && !control.containsMatchIn(clean)) { "Enter 2–120 characters." }
        require(languagePattern.matches(language)) { "Enter a language code such as en or pt-br." }
        require(page in 1..5)
        val encoded = URLEncoder.encode(clean, "UTF-8")
        val result = http.get<SubtitleSearchPage>("/subtitle-search?query=$encoded&language=$language&page=$page")
        require(result.page == page && result.totalPages in page..5 && result.items.size <= 50) { "Invalid subtitle results." }
        val ids = mutableSetOf<String>()
        result.items.forEach { item ->
            require(Regex("[1-9][0-9]{0,11}").matches(item.id) && ids.add(item.id) &&
                languagePattern.matches(item.language) && displayText(item.title, 160) && displayText(item.release, 160) &&
                (item.year == null || item.year in 1800..2200) && item.downloadCount >= 0 && item.files.size <= 8) {
                "Invalid subtitle results."
            }
            val files = mutableSetOf<Int>()
            val parts = mutableSetOf<Int>()
            item.files.forEach { file ->
                require(file.id > 0 && files.add(file.id) && file.part in 1..1000 && parts.add(file.part) &&
                    displayText(file.name, 160) && '/' !in file.name && '\\' !in file.name) { "Invalid subtitle file." }
            }
            require(item.downloadToken == null || (item.downloadToken.length <= 256 &&
                ticketPattern.matches(item.downloadToken) && item.files.size == 1 && item.files[0].part == 1)) {
                "Invalid subtitle selection."
            }
        }
        return result
    }

    suspend fun download(item: SubtitleSearchItem): DownloadedSubtitle {
        val file = item.files.singleOrNull()?.takeIf { it.part == 1 } ?: error("This subtitle has multiple parts.")
        val ticket = item.downloadToken ?: error("Subtitle downloads are unavailable.")
        val response = http.postJson<SubtitleDownloadRequest, SubtitleDownloadResponse>(
            "/subtitle-search/download", SubtitleDownloadRequest(file.id, ticket),
        )
        require(response.fileId == file.id && response.language == item.language &&
            displayText(response.fileName, 160) && Regex("[^/\\\\]+\\.vtt", RegexOption.IGNORE_CASE).matches(response.fileName)) {
            "Invalid subtitle download."
        }
        return withContext(Dispatchers.Default) {
            val normalized = response.content.removePrefix("\uFEFF").replace("\r\n", "\n").replace('\r', '\n').trimEnd()
            val content = SharedSubtitleFile.validate(normalized)
            DownloadedSubtitle(response.fileName, response.language, content, SubtitleParser.parseToCues(response.fileName, content))
        }
    }
}
