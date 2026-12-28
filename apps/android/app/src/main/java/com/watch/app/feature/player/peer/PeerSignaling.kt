package com.watch.app.feature.player.peer

import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import livekit.org.webrtc.PeerConnection
import java.util.UUID

@Serializable
internal data class PeerIceServer(val urls: List<String>, val username: String? = null, val credential: String? = null)

@Serializable
internal data class PeerMessage(val peerId: String, val senderUserId: String, val signal: JsonObject)

@Serializable
internal data class PeerInbox(val signals: List<PeerMessage>, val iceServers: List<PeerIceServer>)

@Serializable
private data class PeerEnvelope(
    val fingerprint: String, val revision: Int, val peerId: String, val targetUserId: String, val signal: JsonObject,
)

internal class PeerSignaling(private val http: WatchHttpClient, private val roomId: String) {
    suspend fun receive(fingerprint: String, revision: Int, peerId: String?): PeerInbox {
        require(digest.matches(fingerprint) && revision >= 0 && (peerId == null || isUuid(peerId)))
        val inbox = http.get<PeerInbox>("/rooms/$roomId/p2p-signals?fingerprint=$fingerprint&revision=$revision" +
            (peerId?.let { "&peerId=$it" } ?: ""))
        require(inbox.signals.size <= 8 && inbox.iceServers.size <= 8)
        require(inbox.signals.all { isUuid(it.peerId) && isUuid(it.senderUserId) })
        inbox.iceServers.forEach { server ->
            require(server.urls.size in 1..8 && server.urls.all { it.length <= 256 && iceUrl.matches(it) })
            if (server.urls.any { it.startsWith("turn", true) }) {
                require(server.username != null && server.username.length <= 160 &&
                    server.credential != null && server.credential.length <= 256)
            }
        }
        return inbox
    }

    suspend fun send(fingerprint: String, revision: Int, peerId: String, target: String, signal: JsonObject) {
        require(digest.matches(fingerprint) && revision >= 0 && isUuid(peerId) && isUuid(target))
        http.postJson<PeerEnvelope, JsonObject>("/rooms/$roomId/p2p-signals",
            PeerEnvelope(fingerprint, revision, peerId, target, signal))
    }

    companion object {
        private val digest = Regex("[0-9a-f]{64}")
        private val iceUrl = Regex("(?i)^(stun|stuns|turn|turns):[a-z0-9.\\[\\]:-]+(?:\\?transport=(udp|tcp))?$")
        fun isUuid(value: String) = runCatching { UUID.fromString(value).toString() == value.lowercase() }.getOrDefault(false)
        fun servers(entries: List<PeerIceServer>): List<PeerConnection.IceServer> = entries.map {
            PeerConnection.IceServer.builder(it.urls).setUsername(it.username.orEmpty())
                .setPassword(it.credential.orEmpty()).createIceServer()
        }
        fun ping() = buildJsonObject { put("type", "ping") }
    }
}
