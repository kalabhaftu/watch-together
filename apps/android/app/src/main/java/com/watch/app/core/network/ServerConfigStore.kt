package com.watch.app.core.network

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.watch.app.BuildConfig
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private val Context.serverConfigDataStore by preferencesDataStore(name = "watch_server_config")

class ServerConfigStore(private val context: Context) {
    private val originKey = stringPreferencesKey("api_origin")

    val apiOriginFlow: Flow<String> = context.serverConfigDataStore.data.map { prefs ->
        normalizeApiOrigin(prefs[originKey]) ?: BuildConfig.DEFAULT_API_ORIGIN
    }

    suspend fun currentOrigin(): String = apiOriginFlow.first()

    suspend fun browserOrigin(): String {
        val configured = normalizeApiOrigin(BuildConfig.WEB_ORIGIN)
        if (configured != null && (BuildConfig.DEBUG || configured.startsWith("https://"))) return configured
        val api = currentOrigin()
        if (BuildConfig.DEBUG && api.startsWith("http://10.0.2.2:")) return "http://localhost:3000"
        throw ApiException(null, "web_origin_required", "Configure the server's allowlisted WEB_ORIGIN for protected media changes.")
    }

    suspend fun setOrigin(raw: String): Result<String> {
        val normalized = normalizeApiOrigin(raw)
            ?: return Result.failure(IllegalArgumentException("Enter a valid HTTP or HTTPS server URL without a path or query."))
        if (!BuildConfig.DEBUG && !normalized.startsWith("https://")) {
            return Result.failure(IllegalArgumentException("Release builds require an HTTPS server URL."))
        }
        context.serverConfigDataStore.edit { prefs ->
            prefs[originKey] = normalized
        }
        return Result.success(normalized)
    }

    suspend fun resetToDefault(): String {
        context.serverConfigDataStore.edit { prefs -> prefs.remove(originKey) }
        return BuildConfig.DEFAULT_API_ORIGIN
    }

    companion object {
        fun normalizeApiOrigin(raw: String?): String? {
            if (raw.isNullOrBlank()) return null
            val trimmed = raw.trim().trimEnd('/')
            val parsed = trimmed.toHttpUrlOrNull() ?: return null
            if (parsed.username.isNotEmpty() || parsed.password.isNotEmpty()) return null
            if (parsed.encodedPath != "/" || parsed.query != null || parsed.fragment != null) return null
            val portPart = if ((parsed.scheme == "http" && parsed.port == 80) || (parsed.scheme == "https" && parsed.port == 443)) {
                ""
            } else {
                ":${parsed.port}"
            }
            return "${parsed.scheme}://${parsed.host}$portPart"
        }
    }
}
