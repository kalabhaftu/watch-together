package com.watch.app.feature.catalog

import android.util.JsonReader
import android.util.JsonToken
import com.watch.app.BuildConfig
import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import java.io.FilterInputStream
import java.io.IOException
import java.io.InputStream
import java.io.InputStreamReader
import java.util.concurrent.TimeUnit

internal enum class VideoDirectoryProvider { ARCHIVE, IPTV }

internal data class DirectoryVideo(
    val id: String,
    val title: String,
    val category: String,
    val categories: List<String> = emptyList(),
    val url: String? = null,
    val logo: String? = null,
)

internal data class ChannelPage(val items: List<DirectoryVideo>, val categories: List<String>, val total: Int)

private data class DirectoryRow(val fields: Map<String, String>, val categories: List<String>)
private const val MAX_DIRECTORY_BYTES = 32 * 1024 * 1024L
private val rowFields = setOf("id", "name", "title", "year", "identifier", "channel", "url", "logo", "category", "referrer", "user_agent", "is_nsfw", "closed", "private")

/** Public directory requests never use the Watch session or follow redirects. */
internal class VideoDirectoryRepository {
    private val client = OkHttpClient.Builder()
        .followRedirects(false).followSslRedirects(false)
        .callTimeout(15, TimeUnit.SECONDS).build()

    suspend fun films(query: String, page: Int): List<DirectoryVideo> {
        val words = query.replace(Regex("[^\\p{L}\\p{N} ]"), " ").trim()
        val url = "https://archive.org/advancedsearch.php".toHttpUrl().newBuilder()
            .addQueryParameter("q", "collection:feature_films AND mediatype:movies AND format:\"MPEG4\"" +
                if (words.isEmpty()) "" else " AND title:($words)")
            .addQueryParameter("output", "json").addQueryParameter("rows", "24")
            .addQueryParameter("page", page.toString()).addQueryParameter("sort[]", "downloads desc")
            .apply { listOf("identifier", "title", "year").forEach { addQueryParameter("fl[]", it) } }.build()
        return fetch(url.toString()) { reader ->
            val result = mutableListOf<DirectoryVideo>()
            reader.readObjectFields { name ->
                if (name == "response") reader.readObjectFields { field ->
                    if (field == "docs") reader.readRows { row ->
                        val id = row.fields["identifier"].orEmpty()
                        val title = row.fields["title"].orEmpty()
                        if (id.matches(Regex("[\\w-][\\w.-]*")) && title.isNotBlank()) {
                            result += DirectoryVideo(id, title, row.fields["year"] ?: "Film")
                        }
                    } else reader.skipValue()
                } else reader.skipValue()
            }
            result
        }
    }

    suspend fun resolveFilm(id: String): String {
        require(id.matches(Regex("[\\w-][\\w.-]*")))
        val url = "https://archive.org/metadata".toHttpUrl().newBuilder().addPathSegment(id).build()
        return fetch(url.toString()) { reader ->
            var filename: String? = null
            reader.readObjectFields { name ->
                if (name == "files") reader.readRows { row ->
                    val file = row.fields["name"].orEmpty()
                    if (filename == null && !row.fields["private"].isTruthy() &&
                        file.matches(Regex("[^/\\\\]+\\.mp4", RegexOption.IGNORE_CASE))) filename = file
                } else reader.skipValue()
            }
            val file = filename ?: error("No public MP4 is available for this title.")
            "https://archive.org/download".toHttpUrl().newBuilder().addPathSegment(id).addPathSegment(file).build().toString()
        }
    }

    suspend fun channels(query: String, category: String?, page: Int): ChannelPage {
        val url = (BuildConfig.WEB_ORIGIN.trimEnd('/') + "/api/media-catalog/channels").toHttpUrl().newBuilder()
            .addQueryParameter("q", query.take(100))
            .addQueryParameter("page", page.coerceIn(1, 1000).toString())
            .apply { if (category != null) addQueryParameter("category", category.take(80)) }.build()
        return fetch(url.toString()) { reader ->
            val items = mutableListOf<DirectoryVideo>()
            val categories = mutableListOf<String>()
            var total = 0
            reader.readObjectFields { name ->
                when (name) {
                    "items" -> reader.readRows { row ->
                        val id = row.fields["id"].orEmpty()
                        val title = row.fields["title"].orEmpty()
                        val stream = row.fields["url"]?.safeDirectoryUrl()
                        val logo = row.fields["logo"]?.safeDirectoryUrl()
                        if (id.isNotBlank() && title.isNotBlank() && stream != null) {
                            items += DirectoryVideo(id, title, row.fields["category"] ?: "general", row.categories, stream, logo)
                        }
                    }
                    "categories" -> {
                        reader.beginArray()
                        while (reader.hasNext()) {
                            if (reader.peek() == JsonToken.STRING) categories += reader.nextString().take(80) else reader.skipValue()
                        }
                        reader.endArray()
                    }
                    "total" -> total = reader.nextInt().coerceAtLeast(0)
                    else -> reader.skipValue()
                }
            }
            ChannelPage(items.take(24), categories.distinct().take(500), total)
        }
    }

    private suspend fun <T> fetch(url: String, parse: (JsonReader) -> T): T = suspendCancellableCoroutine { continuation ->
        val call = client.newCall(Request.Builder().url(url).header("Accept", "application/json").build())
        continuation.invokeOnCancellation { call.cancel() }
        call.enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) { continuation.resumeWith(Result.failure(e)) }
            override fun onResponse(call: Call, response: Response) {
                val result = runCatching {
                    response.use {
                        require(it.isSuccessful) { "The directory is unavailable." }
                        val body = requireNotNull(it.body)
                        require(body.contentLength() <= MAX_DIRECTORY_BYTES) { "The directory is too large." }
                        JsonReader(InputStreamReader(LimitedDirectoryStream(body.byteStream()), Charsets.UTF_8)).use(parse)
                    }
                }
                continuation.resumeWith(result)
            }
        })
    }
}

private fun String?.isTruthy() = this != null && this != "" && !equals("false", true) && this != "0"

private fun JsonReader.readObjectFields(read: (String) -> Unit) {
    beginObject()
    while (hasNext()) read(nextName())
    endObject()
}

private fun JsonReader.readRows(consume: (DirectoryRow) -> Unit) {
    beginArray()
    while (hasNext()) {
        if (peek() != JsonToken.BEGIN_OBJECT) { skipValue(); continue }
        val fields = mutableMapOf<String, String>()
        val categories = mutableListOf<String>()
        readObjectFields { name ->
            when {
                name == "categories" && peek() == JsonToken.BEGIN_ARRAY -> {
                    beginArray()
                    while (hasNext()) {
                        if (peek() == JsonToken.STRING) categories += nextString() else skipValue()
                    }
                    endArray()
                }
                name in rowFields -> when (peek()) {
                    JsonToken.STRING, JsonToken.NUMBER -> fields[name] = nextString()
                    JsonToken.BOOLEAN -> fields[name] = nextBoolean().toString()
                    else -> skipValue()
                }
                else -> skipValue()
            }
        }
        consume(DirectoryRow(fields, categories))
    }
    endArray()
}

private class LimitedDirectoryStream(input: InputStream) : FilterInputStream(input) {
    private var count = 0L
    override fun read(): Int = super.read().also { if (it >= 0) checkLimit(1) }
    override fun read(buffer: ByteArray, offset: Int, length: Int): Int =
        `in`.read(buffer, offset, length).also { if (it > 0) checkLimit(it) }
    private fun checkLimit(bytes: Int) {
        count += bytes
        require(count <= MAX_DIRECTORY_BYTES) { "The directory is too large." }
    }
}

private fun String.safeDirectoryUrl(): String? {
    if (length > 2048) return null
    val url = toHttpUrlOrNull() ?: return null
    return if (url.isHttps && url.username.isEmpty() && url.password.isEmpty()) url.toString() else null
}
