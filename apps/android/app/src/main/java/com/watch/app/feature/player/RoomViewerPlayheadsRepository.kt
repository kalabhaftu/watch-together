package com.watch.app.feature.player

import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.contracts.MAX_ROOM_CAPACITY
import kotlinx.serialization.Serializable
import java.time.Instant

private const val MAX_POSITION_MS = 604_800_000L
private val viewerIdPattern = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$", RegexOption.IGNORE_CASE)

@Serializable
data class ViewerPlayhead(val userId: String, val positionMs: Long, val observedAt: String)

@Serializable
data class ViewerPlayheads(
    val roomId: String,
    val revision: Int,
    val viewers: List<ViewerPlayhead>,
    val groupPositionMs: Long?,
)

@Serializable
private data class ViewerPlayheadReport(val revision: Int, val positionMs: Long)

/** Room membership and revision are checked by the API on every request. */
class RoomViewerPlayheadsRepository(private val http: WatchHttpClient) {
    suspend fun read(roomId: String, revision: Int): ViewerPlayheads =
        validate(http.get("/rooms/$roomId/viewer-playheads"), roomId, revision)

    suspend fun publish(roomId: String, revision: Int, positionMs: Long): ViewerPlayheads {
        require(revision > 0 && positionMs in 0..MAX_POSITION_MS)
        return validate(
            http.putJson<ViewerPlayheadReport, ViewerPlayheads>(
                "/rooms/$roomId/viewer-playheads", ViewerPlayheadReport(revision, positionMs),
            ), roomId, revision,
        )
    }

    suspend fun clear(roomId: String) {
        http.delete<Unit>("/rooms/$roomId/viewer-playheads")
    }

    private fun validate(data: ViewerPlayheads, roomId: String, revision: Int): ViewerPlayheads {
        require(data.roomId.equals(roomId, ignoreCase = true) && data.revision == revision && revision > 0)
        require(data.viewers.size <= MAX_ROOM_CAPACITY && data.viewers.map { it.userId.lowercase() }.distinct().size == data.viewers.size)
        require(data.viewers.all {
            viewerIdPattern.matches(it.userId) && it.positionMs in 0..MAX_POSITION_MS &&
                runCatching { Instant.parse(it.observedAt) }.isSuccess
        })
        require((data.viewers.isEmpty()) == (data.groupPositionMs == null))
        require(data.groupPositionMs == null || data.groupPositionMs in 0..MAX_POSITION_MS)
        return data
    }
}
