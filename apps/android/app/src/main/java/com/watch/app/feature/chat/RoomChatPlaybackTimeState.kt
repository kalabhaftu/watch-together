package com.watch.app.feature.chat

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import java.io.IOException

/** Keeps timestamp requests scoped to visible messages and rechecks visibility on resume. */
@Composable
fun rememberRoomChatPlaybackTimes(
    roomId: String,
    messageIds: List<String>,
    repository: RoomChatRepository,
): Map<String, Long> {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var resumeGeneration by remember(roomId) { mutableIntStateOf(0) }
    val cache = remember(roomId, repository, resumeGeneration) { mutableMapOf<String, Long?>() }
    var times by remember(roomId, repository, resumeGeneration) { mutableStateOf<Map<String, Long>>(emptyMap()) }
    DisposableEffect(lifecycle, roomId) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) resumeGeneration++
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    val ids = messageIds.map { it.lowercase() }.distinct()
    LaunchedEffect(roomId, repository, ids, resumeGeneration) {
        cache.keys.retainAll(ids.toSet())
        times = cache.mapNotNull { (id, time) -> time?.let { id to it } }.toMap()
        val missing = ids.filterNot { it in cache }
        if (missing.isEmpty()) return@LaunchedEffect
        for (attempt in 0..3) {
            try {
                val loaded = repository.loadPlaybackTimes(roomId, missing)
                currentCoroutineContext().ensureActive()
                missing.forEach { cache[it] = loaded[it] }
                times = cache.mapNotNull { (id, time) -> time?.let { id to it } }.toMap()
                break
            } catch (e: CancellationException) {
                throw e
            } catch (e: IOException) {
                val status = (e as? ApiException)?.status
                if (status == 401 || status == 403 || status == 404) {
                    cache.clear()
                    times = emptyMap()
                    break
                }
                val retryable = status == null || status == 408 || status == 425 || status == 429 || status >= 500
                if (!retryable || attempt == 3) break
                delay(if (status == 429) 15_000L * (attempt + 1) else 1_000L shl attempt)
            } catch (_: IllegalStateException) {
                break
            } catch (_: IllegalArgumentException) {
                break
            }
        }
    }
    val visible = ids.toSet()
    return times.filterKeys { it in visible }
}

fun roomChatPlaybackTimeLabel(positionMs: Long): String {
    val seconds = positionMs / 1_000
    val hours = seconds / 3_600
    val minutes = seconds / 60 % 60
    val remainder = (seconds % 60).toString().padStart(2, '0')
    return if (hours > 0) "$hours:${minutes.toString().padStart(2, '0')}:$remainder" else "$minutes:$remainder"
}
