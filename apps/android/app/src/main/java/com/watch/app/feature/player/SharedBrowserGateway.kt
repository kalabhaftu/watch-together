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

internal class SharedBrowserGateway(private val http: WatchHttpClient, private val roomId: String) {
    private val path = "/rooms/$roomId/shared-browser/session"

    suspend fun session(): SharedBrowserSession? =
        http.get<SharedBrowserSessionResponse>(path).session?.also(::validateSession)

    suspend fun start(screen: SharedBrowserScreenPreset? = null): SharedBrowserSession =
        requireNotNull(http.putJson<SharedBrowserStartRequest, SharedBrowserSessionResponse>(
            path, SharedBrowserStartRequest(UUID.randomUUID().toString(), screen),
        ).session).also(::validateSession)

    suspend fun assign(session: SharedBrowserSession, userId: String?): SharedBrowserSession {
        val body = buildJsonObject {
            if (userId == null) put("targetUserId", JsonNull) else put("targetUserId", userId)
            put("expectedRevision", session.revision)
        }
        return requireNotNull(http.putJson<kotlinx.serialization.json.JsonObject, SharedBrowserSessionResponse>(
            "$path/${session.id}/controller", body,
        ).session).also {
            validateSession(it)
            require(it.id.equals(session.id, ignoreCase = true) && it.revision >= session.revision) {
                "The server returned an invalid browser controller assignment."
            }
        }
    }

    suspend fun stop(session: SharedBrowserSession) {
        val ended = requireNotNull(http.delete<SharedBrowserSessionResponse>("$path/${session.id}").session)
        validateSession(ended)
        require(ended.id.equals(session.id, ignoreCase = true) && ended.status == "ended") {
            "The shared browser did not stop."
        }
    }

    suspend fun join(session: SharedBrowserSession): BrowserConnection {
        val response = http.postEmpty<SharedBrowserJoinResponse>("$path/${session.id}/join-credential")
        val expected = "/shared-browser/rooms/${roomId.lowercase()}/sessions/${session.id.lowercase()}"
        require(response.gatewayPath == expected) { "The server returned an invalid browser gateway." }
        require((runCatching { Instant.parse(response.expiresAt).toEpochMilli() }.getOrNull() ?: 0L) > System.currentTimeMillis()) {
            "The browser connection has expired."
        }
        val url = http.url(expected)
        val parsed = requireNotNull(url.toHttpUrlOrNull()) { "The browser gateway is invalid." }
        val grant = http.cookieJar.loadForRequest(parsed).singleOrNull {
            it.name == "watch_shared_browser" && it.path == expected && it.httpOnly
        } ?: error("The browser gateway credential was not received.")
        return BrowserConnection(url, grant)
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
