package com.watch.app.feature.player

import com.watch.app.core.contracts.SharedBrowserSession
import com.watch.app.core.contracts.SharedBrowserSessionResponse
import com.watch.app.core.contracts.SharedBrowserStartRequest
import com.watch.app.core.contracts.SharedBrowserScreenPreset
import com.watch.app.core.contracts.SharedBrowserJoinResponse
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.time.Instant
import java.util.UUID
import kotlinx.serialization.encodeToString
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

internal class SharedBrowserGateway(private val http: WatchHttpClient, private val roomId: String) {
    private val path = "/rooms/$roomId/shared-browser/session"
    private val joinMutex = Mutex()

    // Starting and stopping workers can take up to 30 seconds on the server.
    private suspend fun request(method: String, path: String, body: RequestBody? = null): SharedBrowserSessionResponse =
        http.executeRaw(method, path, body, readTimeoutSeconds = 45) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            http.json.decodeFromString<SharedBrowserSessionResponse>(response.body?.string() ?: error("Empty browser response."))
        }

    private fun jsonBody(value: String) = value.toRequestBody("application/json".toMediaType())

    suspend fun session(): SharedBrowserSession? =
        request("GET", path).session?.also(::validateSession)

    suspend fun start(screen: SharedBrowserScreenPreset?, requestId: String): SharedBrowserSession =
        requireNotNull(request("PUT", path, jsonBody(
            http.json.encodeToString(SharedBrowserStartRequest(requestId, screen)),
        )).session).also(::validateSession)

    suspend fun assign(session: SharedBrowserSession, userId: String?): SharedBrowserSession {
        val body = buildJsonObject {
            if (userId == null) put("targetUserId", JsonNull) else put("targetUserId", userId)
            put("expectedRevision", session.revision)
        }
        return requireNotNull(request("PUT", "$path/${session.id}/controller", jsonBody(
            http.json.encodeToString(body),
        )).session).also {
            validateSession(it)
            require(it.id.equals(session.id, ignoreCase = true) && it.revision >= session.revision) {
                "The server returned an invalid browser controller assignment."
            }
        }
    }

    suspend fun stop(session: SharedBrowserSession) {
        val ended = requireNotNull(request("DELETE", "$path/${session.id}").session)
        validateSession(ended)
        require(ended.id.equals(session.id, ignoreCase = true) && ended.status == "ended") {
            "The shared browser did not stop."
        }
    }

    suspend fun join(session: SharedBrowserSession, userId: String): BrowserConnection = joinMutex.withLock {
        val response = http.executeRaw(
            "POST", "$path/${session.id}/join-credential", ByteArray(0).toRequestBody(null), readTimeoutSeconds = 45,
        ) { result ->
            if (!result.isSuccessful) throw http.toApiException(result)
            http.json.decodeFromString<SharedBrowserJoinResponse>(result.body?.string() ?: error("Empty browser credential."))
        }
        val expected = "/shared-browser/rooms/${roomId.lowercase()}/sessions/${session.id.lowercase()}"
        require(response.gatewayPath == expected) { "The server returned an invalid browser gateway." }
        val expiresAt = runCatching { Instant.parse(response.expiresAt).toEpochMilli() }.getOrNull() ?: 0L
        require(expiresAt > System.currentTimeMillis()) {
            "The browser connection has expired."
        }
        // The browser gateway is a separate, unversioned service with a path-scoped cookie.
        val url = http.baseOrigin().trimEnd('/') + expected
        val parsed = requireNotNull(url.toHttpUrlOrNull()) { "The browser gateway is invalid." }
        val grant = http.cookieJar.loadForRequest(parsed).singleOrNull {
            it.name == "watch_shared_browser" && it.path == expected && it.httpOnly
        } ?: error("The browser gateway credential was not received.")
        BrowserConnection(url, grant, expiresAt, session.controllerUserId.equals(userId, ignoreCase = true))
    }

    private fun validateSession(session: SharedBrowserSession) {
        require(session.roomId.equals(roomId, ignoreCase = true) &&
            runCatching { UUID.fromString(session.id) }.isSuccess &&
            session.revision > 0 &&
            session.status in setOf("starting", "running", "stopping", "ended", "failed")) {
            "The server returned an invalid browser session."
        }
    }
}
