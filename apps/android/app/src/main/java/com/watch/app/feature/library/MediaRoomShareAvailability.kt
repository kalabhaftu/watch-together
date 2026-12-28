package com.watch.app.feature.library

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.watch.app.core.contracts.MediaAsset
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit

internal enum class RoomShareAvailability { CHECKING, PROCESSING, READY, UNAVAILABLE }

internal fun hasNativeRoomPlayback(asset: MediaAsset): Boolean =
    asset.fileName.substringAfterLast('.', "").lowercase() in setOf("mp4", "webm")

/** Check non-native uploads with bounded concurrency while this picker is visible. */
@Composable
internal fun rememberRoomShareAvailability(
    assets: List<MediaAsset>,
    repository: MediaLibraryRepository,
    revision: Int = 0,
): Map<String, RoomShareAvailability> {
    val ids = assets.filterNot(::hasNativeRoomPlayback).map { it.id }.distinct().sorted()
    var states by remember(ids, repository, revision) {
        mutableStateOf(ids.associateWith { RoomShareAvailability.CHECKING })
    }
    LaunchedEffect(ids, repository, revision) {
        val semaphore = Semaphore(6)
        var pending = ids
        while (pending.isNotEmpty()) {
            val results = coroutineScope {
                pending.map { id ->
                    async {
                        val state = semaphore.withPermit {
                            try {
                                val result = repository.getProcessing(id)
                                when {
                                    result.job.state == "ready" && result.renditions.any { it.videoCodec.equals("h264", true) } ->
                                        RoomShareAvailability.READY
                                    result.job.state in setOf("waiting_capacity", "queued", "probing", "cancel_requested") ->
                                        RoomShareAvailability.PROCESSING
                                    else -> RoomShareAvailability.UNAVAILABLE
                                }
                            } catch (e: CancellationException) {
                                throw e
                            } catch (_: Exception) {
                                RoomShareAvailability.UNAVAILABLE
                            }
                        }
                        id to state
                    }
                }.awaitAll()
            }
            states = states + results
            pending = results.filter { it.second == RoomShareAvailability.PROCESSING }.map { it.first }
            if (pending.isNotEmpty()) delay(5_000)
        }
    }
    return states
}
