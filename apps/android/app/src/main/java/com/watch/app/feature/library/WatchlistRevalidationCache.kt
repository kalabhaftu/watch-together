package com.watch.app.feature.library

import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.SerializationException
import kotlinx.serialization.decodeFromString
import java.util.concurrent.atomic.AtomicLong

/** Mounted-view cache. Its owner must be recreated when the signed-in account changes. */
internal class WatchlistRevalidationCache<T : Any> {
    private data class Entry<T>(val key: String, val tag: String, val value: T, val writeEpoch: Long)
    internal data class Request<T>(val key: String, val generation: Long, val epoch: Long, val tag: String?, val value: T?)
    private var entry: Entry<T>? = null
    private var generation = 0L

    @Synchronized
    fun snapshot(): T? = entry?.takeIf { it.writeEpoch == writeEpoch.get() }?.value

    @Synchronized
    fun begin(key: String): Request<T> {
        val epoch = writeEpoch.get()
        val current = entry?.takeIf { it.key == key && it.writeEpoch == epoch }
        if (current == null) entry = null
        return Request(key, ++generation, epoch, current?.tag, current?.value)
    }

    @Synchronized
    fun isCurrent(request: Request<T>) = generation == request.generation && writeEpoch.get() == request.epoch

    @Synchronized
    fun save(request: Request<T>, tag: String?, value: T): Boolean {
        if (!isCurrent(request)) return false
        entry = tag?.let { Entry(request.key, it, value, request.epoch) }
        return true
    }

    @Synchronized
    fun clear() { generation++; entry = null }

    @Synchronized
    fun clear(request: Request<T>) { if (generation == request.generation) clear() }

    companion object {
        private val writeEpoch = AtomicLong()

        fun invalidate() { writeEpoch.incrementAndGet() }
    }
}

@PublishedApi internal val watchlistTag = Regex("W/\"[0-9a-f]{64}\"")

@PublishedApi
internal fun <T : Any> invalidWatchlistResponse(
    cache: WatchlistRevalidationCache<T>?, request: WatchlistRevalidationCache.Request<T>?,
): Nothing {
    if (request != null) cache?.clear(request)
    throw ApiException(502, "invalid_watchlist_response", "The watchlist service returned an unexpected response. Refresh and try again.")
}

internal suspend inline fun <reified T : Any> readConditionalWatchlist(
    http: WatchHttpClient,
    path: String,
    cache: WatchlistRevalidationCache<T>?,
    crossinline valid: (T) -> Boolean,
): T {
    val origin = http.baseOrigin()
    val request = cache?.begin("$origin:$path")
    val headers = request?.tag?.let { mapOf("If-None-Match" to it) }.orEmpty()
    return http.executeRaw("GET", path, null, headers) { response ->
        val tag = response.header("ETag")?.takeIf { watchlistTag.matches(it) }
        if (request != null && !cache.isCurrent(request)) invalidWatchlistResponse(cache, request)
        if (response.code == 304) {
            if (request?.value != null && request.tag != null && tag == request.tag) return@executeRaw request.value
            invalidWatchlistResponse(cache, request)
        }
        if (!response.isSuccessful) {
            if (request != null) cache.clear(request)
            throw http.toApiException(response)
        }
        val value = try {
            http.json.decodeFromString<T>(response.body?.string().orEmpty())
        } catch (_: SerializationException) {
            invalidWatchlistResponse(cache, request)
        } catch (_: IllegalArgumentException) {
            invalidWatchlistResponse(cache, request)
        }
        if (!valid(value)) invalidWatchlistResponse(cache, request)
        if (request != null && !cache.save(request, tag, value)) invalidWatchlistResponse(cache, request)
        value
    }
}

/** Invalidate before and after a write, including uncertain network outcomes. */
internal suspend fun <T> mutateWatchlist(action: suspend () -> T): T {
    WatchlistRevalidationCache.invalidate()
    return try { action() } finally { WatchlistRevalidationCache.invalidate() }
}
