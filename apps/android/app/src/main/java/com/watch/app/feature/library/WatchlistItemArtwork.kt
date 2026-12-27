package com.watch.app.feature.library

import android.os.SystemClock
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.contracts.DiscoveryDetailResponse
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.net.URI

private data class CatalogLink(val mediaType: String, val id: Int)

internal fun isTmdbCatalogLink(value: String): Boolean = catalogLink(value) != null

private fun catalogLink(value: String): CatalogLink? {
    val uri = try { URI(value) } catch (_: Exception) { return null }
    val host = uri.host?.lowercase()?.removeSuffix(".") ?: return null
    val catalogHost = listOf("themoviedb.org", "tmdb.org").any { host == it || host.endsWith(".$it") }
    if (uri.scheme?.lowercase() != "https" || !catalogHost || uri.rawUserInfo != null ||
        uri.rawQuery != null || uri.rawFragment != null || uri.port !in listOf(-1, 443)) return null
    val match = Regex("^/(movie|tv)/(\\d{1,10})$").matchEntire(uri.rawPath.orEmpty()) ?: return null
    val id = match.groupValues[2].toIntOrNull()?.takeIf { it > 0 } ?: return null
    return CatalogLink(match.groupValues[1], id)
}

private fun isPosterUrl(value: String): Boolean {
    val uri = try { URI(value) } catch (_: Exception) { return false }
    return uri.scheme?.lowercase() == "https" && uri.host?.lowercase() == "image.tmdb.org" &&
        uri.rawUserInfo == null && uri.port in listOf(-1, 443)
}

/** Limits discovery requests while lazy list items enter and leave the viewport. */
internal class WatchlistArtworkLoader(private val http: WatchHttpClient) {
    private val mutex = Mutex()
    private val posters = LinkedHashMap<String, String?>()
    private var lastRequestAt = 0L

    suspend fun posterFor(sourceUrl: String): String? {
        val link = catalogLink(sourceUrl) ?: return null
        val key = "${link.mediaType}:${link.id}"
        return mutex.withLock {
            if (posters.containsKey(key)) return@withLock posters[key]
            val wait = 120L - (SystemClock.elapsedRealtime() - lastRequestAt)
            if (wait > 0) delay(wait)
            lastRequestAt = SystemClock.elapsedRealtime()
            val response = try {
                http.get<DiscoveryDetailResponse>("/discovery/${link.mediaType}/${link.id}")
            } catch (_: ApiException) {
                return@withLock null
            }
            val poster = response.media?.takeIf {
                response.available && it.id == link.id && it.mediaType == link.mediaType
            }?.posterUrl?.takeIf(::isPosterUrl)
            posters[key] = poster
            if (posters.size > 300) posters.remove(posters.keys.first())
            poster
        }
    }
}

@Composable
internal fun WatchlistItemArtwork(sourceUrl: String, loader: WatchlistArtworkLoader) {
    var poster by remember(sourceUrl) { mutableStateOf<String?>(null) }
    LaunchedEffect(sourceUrl, loader) { poster = loader.posterFor(sourceUrl) }
    Box(
        modifier = Modifier.size(width = 52.dp, height = 76.dp)
            .clip(RoundedCornerShape(8.dp)).background(WatchTokens.colorSurface),
        contentAlignment = Alignment.Center,
    ) {
        if (poster != null) {
            AsyncImage(
                model = poster,
                contentDescription = null,
                modifier = Modifier.matchParentSize(),
                contentScale = ContentScale.Crop,
            )
        } else {
            WatchIcon(WatchIcons.Bookmark01, contentDescription = null, size = 22.dp, tint = WatchTokens.colorTextSecondary)
        }
    }
}
