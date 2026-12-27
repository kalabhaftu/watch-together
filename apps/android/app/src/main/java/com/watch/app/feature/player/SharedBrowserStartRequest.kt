package com.watch.app.feature.player

import androidx.compose.runtime.saveable.listSaver
import com.watch.app.core.contracts.SharedBrowserScreenPreset
import com.watch.app.core.contracts.SharedBrowserSession
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import java.util.UUID

/** Retain the request ID when the outcome is uncertain so a retry reuses the reservation. */
internal class SharedBrowserStartRequest private constructor(private var pending: Attempt?) {
    private data class Attempt(val id: String, val screen: SharedBrowserScreenPreset?)

    constructor() : this(null)

    fun clear() { pending = null }

    suspend fun start(gateway: SharedBrowserGateway, screen: SharedBrowserScreenPreset?): SharedBrowserSession {
        val attempt = pending?.takeIf { it.screen == screen }
            ?: Attempt(UUID.randomUUID().toString(), screen).also { pending = it }
        try {
            return gateway.start(screen, attempt.id).also { if (pending == attempt) clear() }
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
            save = { request -> request.pending?.let { listOf(it.id, it.screen?.name.orEmpty()) }.orEmpty() },
            restore = { values ->
                val id = values.getOrNull(0)
                val screenName = values.getOrNull(1)
                val screen = SharedBrowserScreenPreset.entries.firstOrNull { it.name == screenName }
                SharedBrowserStartRequest(if (id == null || screenName == null || (screenName.isNotEmpty() && screen == null)) null else Attempt(id, screen))
            },
        )
    }
}
