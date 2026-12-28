package com.watch.app.feature.library

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay

internal enum class PrivateProcessingState { CHECKING, ACTIVE, READY, FAILED, UNAVAILABLE }

/** Tracks available sources independently so a processing outage does not block the original. */
internal class PrivateLibraryPlaybackAvailability {
    var fileName by mutableStateOf<String?>(null)
        internal set
    var processing by mutableStateOf(PrivateProcessingState.CHECKING)
        internal set
    var renditions by mutableStateOf<List<Int>>(emptyList())
        internal set
    private var originalOnly by mutableStateOf(false)
    var revision by mutableIntStateOf(0)
        private set

    val originalPlayable: Boolean get() = fileName?.substringAfterLast('.', "")?.lowercase() in setOf("mp4", "webm")
    val useHls: Boolean get() = renditions.isNotEmpty() && !originalOnly
    val hlsDisabled: Boolean get() = originalOnly && renditions.isNotEmpty()

    fun disableHls() { originalOnly = true }
    fun retry() {
        originalOnly = false
        revision++
    }
}

@Composable
internal fun rememberPrivateLibraryPlaybackAvailability(
    assetId: String,
    repository: MediaLibraryRepository,
): PrivateLibraryPlaybackAvailability {
    val source = remember(assetId, repository) { PrivateLibraryPlaybackAvailability() }
    val revision = source.revision
    LaunchedEffect(source, revision) {
        if (source.fileName == null) {
            try {
                source.fileName = repository.listAssets().find { it.id.equals(assetId, ignoreCase = true) }?.fileName
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // Processing can still provide a playable HLS source.
            }
        }
    }
    LaunchedEffect(source, revision) {
        var failures = 0
        while (true) {
            try {
                val status = repository.getProcessing(assetId)
                failures = 0
                source.processing = when (status.job.state) {
                    "waiting_capacity", "queued", "probing", "cancel_requested" -> PrivateProcessingState.ACTIVE
                    "ready" -> PrivateProcessingState.READY
                    else -> PrivateProcessingState.FAILED
                }
                source.renditions = if (status.job.state == "ready") status.renditions.map { it.height }.filter { it > 0 }.distinct().sortedDescending() else emptyList()
                if (source.processing != PrivateProcessingState.ACTIVE) break
                delay(5_000)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                failures++
                if ((e is ApiException && e.status == 404) || failures > 5) {
                    source.processing = PrivateProcessingState.UNAVAILABLE
                    source.renditions = emptyList()
                    break
                }
                delay(15_000)
            }
        }
    }
    return source
}
