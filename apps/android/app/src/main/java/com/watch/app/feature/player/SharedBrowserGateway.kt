package com.watch.app.feature.player

import com.watch.app.core.contracts.SharedBrowserSession
import com.watch.app.core.contracts.SharedBrowserOptions
import com.watch.app.core.contracts.SharedBrowserCloudProfiles
import com.watch.app.core.contracts.SharedBrowserScreenPresets
import com.watch.app.core.contracts.SharedBrowserSessionResponse
import com.watch.app.core.contracts.SharedBrowserStartRequest
import com.watch.app.core.contracts.SharedBrowserScreenPreset
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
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

    suspend fun options(): SharedBrowserOptions =
        http.get<SharedBrowserOptions>("/rooms/$roomId/shared-browser/options").also {
            require(it.isValid()) { "The server returned invalid browser options." }
        }

    suspend fun screenPresets(): SharedBrowserScreenPresets =
        http.get<SharedBrowserScreenPresets>("/rooms/$roomId/shared-browser/screen-presets").also {
            require(it.isValid()) { "The server returned invalid browser display options." }
        }

    suspend fun cloudProfiles(): SharedBrowserCloudProfiles =
        http.get<SharedBrowserCloudProfiles>("/rooms/$roomId/shared-browser/cloud-profiles").also {
            require(it.isValid()) { "The server returned invalid browser locations." }
        }

    suspend fun start(screen: SharedBrowserScreenPreset?, requestId: String, durationSeconds: Int?, cloudProfileId: String?): SharedBrowserSession =
        requireNotNull(request("PUT", path, jsonBody(
            http.json.encodeToString(SharedBrowserStartRequest(requestId, screen, durationSeconds, cloudProfileId)),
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
        val expected = "/shared-browser/rooms/${roomId.lowercase()}/sessions/${session.id.lowercase()}"
        http.executeRaw(
            "POST", "$path/${session.id}/join-credential", ByteArray(0).toRequestBody(null), readTimeoutSeconds = 45,
        ) { result ->
            if (!result.isSuccessful) throw http.toApiException(result)
            readBrowserConnection(result, http.json, expected, session.controllerUserId.equals(userId, ignoreCase = true))
        }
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
