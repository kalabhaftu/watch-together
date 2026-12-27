package com.watch.app.feature.catalog

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.Channel
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private data class PendingDrawingCommand(val sessionId: String, val command: JsonObject)

/** Serializes drawing changes while keeping the local board visible until each save completes. */
internal class RoomDrawingCommandQueue {
    private val channel = Channel<PendingDrawingCommand>(Channel.UNLIMITED)
    private var pending by mutableStateOf<List<PendingDrawingCommand>>(emptyList())

    val hasPending: Boolean get() = pending.isNotEmpty()

    fun enqueue(sessionId: String, command: JsonObject) {
        val item = PendingDrawingCommand(sessionId, command)
        if (channel.trySend(item).isSuccess) pending = pending + item
    }

    fun boardState(sessionId: String, state: JsonObject): JsonObject {
        if (state.text("type") !in setOf("whiteboard", "drawing")) return state
        val changes = pending.filter { it.sessionId == sessionId }
        if (changes.isEmpty()) return state
        var strokes = state.objects("strokes")
        changes.forEach { item ->
            when (item.command.text("type")) {
                "stroke" -> (item.command["stroke"] as? JsonObject)?.let { stroke ->
                    if (strokes.none { it.text("id") == stroke.text("id") }) strokes = strokes + stroke
                }
                "erase-strokes" -> {
                    val ids = (item.command["strokeIds"] as? JsonArray).orEmpty().map { it.toString().trim('"') }.toSet()
                    strokes = strokes.filterNot { it.text("id")?.let { id -> id in ids } == true }
                }
            }
        }
        return buildJsonObject {
            state.forEach { (key, value) -> if (key != "strokes") put(key, value) }
            put("strokes", JsonArray(strokes))
        }
    }

    suspend fun drain(
        repository: RoomPlayActivityRepository,
        current: () -> PlayActivitySession?,
        accept: (PlayActivitySession?) -> Unit,
        changed: () -> Unit,
        reportError: (Exception) -> Unit,
    ) {
        for (item in channel) {
            try {
                for (attempt in 0..1) {
                    val active = current()?.takeIf { it.id == item.sessionId } ?: break
                    changed()
                    try {
                        accept(repository.command(active, item.command))
                        changed()
                        break
                    } catch (e: ApiException) {
                        if (e.status != 409 || attempt != 0) throw e
                        accept(repository.current())
                        changed()
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                reportError(e)
            } finally {
                pending = pending.filterNot { it === item }
            }
        }
    }

    fun close() {
        channel.close()
        pending = emptyList()
    }
}
