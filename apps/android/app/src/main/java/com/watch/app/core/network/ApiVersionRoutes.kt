package com.watch.app.core.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.CookieJar
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Select the server's public API boundary before sending any authenticated request. */
internal class ApiVersionRoutes(baseClient: OkHttpClient, private val json: Json) {
    private val probeClient = baseClient.newBuilder()
        .cookieJar(CookieJar.NO_COOKIES)
        .callTimeout(5, TimeUnit.SECONDS)
        .build()
    private val mutex = Mutex()
    private var selection: Selection? = null

    private data class Selection(val origin: String, val prefix: String, val expiresAt: Long)

    suspend fun baseUrl(origin: String): String = withContext(Dispatchers.IO) {
        mutex.withLock {
            val now = System.nanoTime()
            selection?.takeIf { it.origin == origin && now < it.expiresAt }?.let {
                return@withLock origin.trimEnd('/') + it.prefix
            }
            val prefix = try {
                when (val versioned = probe(origin, API_VERSION_PREFIX)) {
                    ProbeResult.Healthy -> API_VERSION_PREFIX
                    ProbeResult.NotFound -> {
                        check(probe(origin, "") == ProbeResult.Healthy) { "The Watch API is unavailable." }
                        ""
                    }
                    is ProbeResult.Failed -> throw ApiException(versioned.status, "api_version", "The Watch API is unavailable.")
                }
            } catch (e: ApiException) {
                throw e
            } catch (e: IOException) {
                throw ApiException(null, "network_error", e.message ?: "Unable to reach the Watch server.")
            } catch (_: IllegalStateException) {
                throw ApiException(null, "api_version", "The Watch API is unavailable.")
            }
            val ttlSeconds = if (prefix.isEmpty()) 60L else 600L
            selection = Selection(origin, prefix, System.nanoTime() + TimeUnit.SECONDS.toNanos(ttlSeconds))
            origin.trimEnd('/') + prefix
        }
    }

    private fun probe(origin: String, prefix: String): ProbeResult {
        val request = Request.Builder().url(origin.trimEnd('/') + prefix + "/health/live").get().build()
        return probeClient.newCall(request).execute().use { response ->
            when {
                response.code == 404 -> ProbeResult.NotFound
                !response.isSuccessful -> ProbeResult.Failed(response.code)
                else -> {
                    val body = response.peekBody(1024).string()
                    val healthy = runCatching { json.decodeFromString<LiveStatus>(body).status == "ok" }.getOrDefault(false)
                    if (healthy) ProbeResult.Healthy else ProbeResult.Failed(response.code)
                }
            }
        }
    }

    private sealed interface ProbeResult {
        data object Healthy : ProbeResult
        data object NotFound : ProbeResult
        data class Failed(val status: Int) : ProbeResult
    }

    @Serializable
    private data class LiveStatus(val status: String)

    companion object {
        // Matches packages/contracts/api-version.ts.
        const val API_VERSION_PREFIX = "/v1"

        fun publicPath(path: String): String {
            val normalized = if (path.startsWith('/')) path else "/$path"
            val pathname = normalized.substringBefore('?')
            require(!normalized.contains('#') && !normalized.contains('\\') &&
                normalized.none { it.code < 32 } &&
                !Regex("%(?:2f|5c|2e|25)", RegexOption.IGNORE_CASE).containsMatchIn(pathname) &&
                pathname.split('/').drop(1).none { it == "." || it == ".." || it.isEmpty() } &&
                pathname != "/internal" && !pathname.startsWith("/internal/") &&
                pathname != API_VERSION_PREFIX && !pathname.startsWith("$API_VERSION_PREFIX/")) {
                "Invalid public API path."
            }
            return normalized
        }
    }
}
