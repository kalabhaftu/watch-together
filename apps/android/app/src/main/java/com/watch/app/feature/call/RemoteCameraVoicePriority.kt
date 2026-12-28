package com.watch.app.feature.call

import io.livekit.android.room.Room
import io.livekit.android.room.track.RemoteTrackPublication
import io.livekit.android.room.track.Track
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Pauses only incoming camera subscriptions, and restores only those it paused. */
internal class RemoteCameraVoicePriority(
    private val scope: CoroutineScope,
    private val currentRoom: () -> Room?,
    private val onPaused: (Boolean) -> Unit,
) {
    private val pausedPublications = mutableSetOf<RemoteTrackPublication>()
    private var paused = false
    private var enabled = false
    private var pendingTarget: Boolean? = null
    private var pending: Job? = null

    fun update(enabled: Boolean, estimate: CameraNetworkEstimate?) {
        this.enabled = enabled
        if (!enabled) {
            cancelPending()
            setPaused(false)
            return
        }
        val network = estimate
        val target = when {
            network == null -> null
            !paused && (!network.online || network.downstreamKbps in 1..150) -> true
            paused && network.online && network.downstreamKbps >= 500 -> false
            else -> null
        }
        if (target == pendingTarget) return
        cancelPending()
        pendingTarget = target
        if (target != null) pending = scope.launch {
            delay(if (target) 15_000L else 30_000L)
            pendingTarget = null
            pending = null
            if (enabled && currentRoom() != null) setPaused(target)
        }
    }

    /** Apply the policy to publications received after pausing or reconnecting. */
    fun roomChanged() {
        if (!paused) return
        val current = cameraPublications()
        pausedPublications.retainAll(current)
        for (publication in current) {
            if (publication in pausedPublications || !publication.isDesired) continue
            if (runCatching { publication.setSubscribed(false) }.isSuccess) pausedPublications.add(publication)
        }
    }

    private fun cameraPublications(): Set<RemoteTrackPublication> = currentRoom()?.remoteParticipants?.values
        ?.flatMap { it.trackPublications.values }
        ?.filterIsInstance<RemoteTrackPublication>()
        ?.filter { it.source == Track.Source.CAMERA }
        ?.toSet().orEmpty()

    private fun setPaused(value: Boolean) {
        if (paused == value) return
        paused = value
        if (value) roomChanged() else {
            val current = cameraPublications()
            for (publication in pausedPublications) {
                if (publication in current && !publication.isDesired) runCatching { publication.setSubscribed(true) }
            }
            pausedPublications.clear()
        }
        onPaused(value)
    }

    private fun cancelPending() {
        pending?.cancel()
        pending = null
        pendingTarget = null
    }

    fun close() {
        cancelPending()
        setPaused(false)
        enabled = false
    }
}
