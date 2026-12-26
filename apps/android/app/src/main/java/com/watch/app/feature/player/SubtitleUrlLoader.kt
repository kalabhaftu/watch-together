package com.watch.app.feature.player

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit

/** Fetches a user-selected public HTTPS subtitle without Watch session cookies. */
internal object SubtitleUrlLoader {
    private val client = OkHttpClient.Builder()
        .followRedirects(false)
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    suspend fun load(raw: String): Pair<String, List<SubtitleCue>> = withContext(Dispatchers.IO) {
        val url = raw.trim().toHttpUrlOrNull() ?: error("Enter a valid HTTPS subtitle URL.")
        require(url.isHttps && url.username.isEmpty() && url.password.isEmpty() && url.fragment == null) {
            "Enter an HTTPS subtitle URL without credentials or a fragment."
        }
        val name = url.pathSegments.lastOrNull().orEmpty()
        require(name.endsWith(".srt", true) || name.endsWith(".vtt", true)) { "The URL must point to an SRT or VTT file." }
        client.newCall(Request.Builder().url(url).get().build()).execute().use { response ->
            require(response.isSuccessful) { "Subtitle download failed (${response.code})." }
            val bytes = (response.body ?: error("Empty subtitle response.")).byteStream().use { readBoundedSubtitle(it) }
            name to SubtitleParser.parseToCues(name, bytes.toString(Charsets.UTF_8))
        }
    }
}
