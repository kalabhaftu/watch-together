package com.watch.app.feature.catalog

import android.util.JsonReader
import android.util.JsonToken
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
)

private data class DirectoryRow(val fields: Map<String, String>, val categories: List<String>)
private const val MAX_DIRECTORY_BYTES = 32 * 1024 * 1024L
private val rowFields = setOf("id", "name", "title", "year", "identifier", "channel", "url", "referrer", "user_agent", "is_nsfw", "closed", "private")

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

    suspend fun channels(): List<DirectoryVideo> {
        val urls = fetch("https://iptv-org.github.io/api/streams.json") { reader ->
            val result = mutableMapOf<String, String>()
            reader.readRows { row ->
                val channel = row.fields["channel"].orEmpty()
                val url = row.fields["url"].orEmpty().takeIf { it.length <= 2048 }?.toHttpUrlOrNull()
                if (channel.isNotBlank() && row.fields["referrer"].isNullOrEmpty() && row.fields["user_agent"].isNullOrEmpty() &&
                    url != null && url.isHttps && url.username.isEmpty() && url.password.isEmpty() &&
                    url.encodedPath.endsWith(".m3u8", ignoreCase = true)) result.putIfAbsent(channel, url.toString())
            }
            result
        }
        return fetch("https://iptv-org.github.io/api/channels.json") { reader ->
            val result = mutableListOf<DirectoryVideo>()
            reader.readRows { row ->
                val id = row.fields["id"].orEmpty()
                val name = row.fields["name"].orEmpty()
                val url = urls[id]
                if (url != null && name.isNotBlank() && !row.fields["is_nsfw"].isTruthy() &&
                    !row.fields["closed"].isTruthy()) {
                    result += DirectoryVideo(id, name, row.categories.firstOrNull() ?: "general", row.categories, url)
                }
            }
            result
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
