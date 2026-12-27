package com.watch.app.core.network

import com.watch.app.BuildConfig
import kotlinx.coroutines.flow.flowOf
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

/** The server is fixed by the application build. Existing user overrides are ignored. */
class ServerConfigStore {
    val apiOriginFlow = flowOf(BuildConfig.DEFAULT_API_ORIGIN)
    suspend fun currentOrigin(): String = BuildConfig.DEFAULT_API_ORIGIN

    suspend fun browserOrigin(): String = BuildConfig.WEB_ORIGIN

    companion object {
        fun normalizeApiOrigin(raw: String?): String? {
            if (raw.isNullOrBlank()) return null
            val parsed = raw.trim().trimEnd('/').toHttpUrlOrNull() ?: return null
            if (parsed.username.isNotEmpty() || parsed.password.isNotEmpty() ||
                parsed.encodedPath != "/" || parsed.query != null || parsed.fragment != null) return null
            return parsed.toString().trimEnd('/')
        }
    }
}
