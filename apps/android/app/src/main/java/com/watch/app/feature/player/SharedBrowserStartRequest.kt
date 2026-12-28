package com.watch.app.feature.player

import androidx.compose.runtime.saveable.listSaver
import com.watch.app.core.contracts.SharedBrowserScreenPreset
import com.watch.app.core.contracts.SharedBrowserSession
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import java.util.UUID

/** Retain the request ID when the outcome is uncertain so a retry reuses the reservation. */
internal class SharedBrowserStartRequest private constructor(private var pending: Attempt?) {
    private data class Attempt(val id: String, val screen: SharedBrowserScreenPreset?, val durationSeconds: Int?, val cloudProfileId: String?)

    constructor() : this(null)

    fun clear() { pending = null }

    suspend fun start(gateway: SharedBrowserGateway, screen: SharedBrowserScreenPreset?, durationSeconds: Int?, cloudProfileId: String?): SharedBrowserSession {
        val attempt = pending?.takeIf { it.screen == screen && it.durationSeconds == durationSeconds && it.cloudProfileId == cloudProfileId }
            ?: Attempt(UUID.randomUUID().toString(), screen, durationSeconds, cloudProfileId).also { pending = it }
        try {
            return gateway.start(screen, attempt.id, durationSeconds, cloudProfileId).also { if (pending == attempt) clear() }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: ApiException) {
            val status = error.status
            if (status != null && status in 400..499 && status !in setOf(408, 429) && pending == attempt) clear()
            throw error
        }
    }

    companion object {
        val Saver = listSaver<SharedBrowserStartRequest, String>(
            save = { request -> request.pending?.let { listOf(it.id, it.screen?.name.orEmpty(), it.durationSeconds?.toString().orEmpty(), it.cloudProfileId.orEmpty()) }.orEmpty() },
            restore = { values ->
                val id = values.getOrNull(0)
                val screenName = values.getOrNull(1)
                val screen = SharedBrowserScreenPreset.entries.firstOrNull { it.name == screenName }
                val durationText = values.getOrNull(2).orEmpty()
                val duration = durationText.toIntOrNull()
                val profile = values.getOrNull(3).orEmpty().takeIf { it.isNotEmpty() }
                val invalid = id == null || screenName == null || (screenName.isNotEmpty() && screen == null) ||
                    (durationText.isNotEmpty() && (duration == null || duration !in 60..86_400)) ||
                    (profile != null && !Regex("[a-z][a-z0-9-]{0,31}").matches(profile))
                SharedBrowserStartRequest(if (invalid) null else Attempt(requireNotNull(id), screen, duration, profile))
            },
        )
    }
}
