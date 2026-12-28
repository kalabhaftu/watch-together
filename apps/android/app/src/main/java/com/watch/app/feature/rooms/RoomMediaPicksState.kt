package com.watch.app.feature.rooms

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.contracts.RoomWatchlistResponse
import com.watch.app.feature.library.WatchlistRevalidationCache
import com.watch.app.feature.shell.LocalWatchTabDataCache
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

internal class RoomMediaPicksState(
    private val roomId: String,
    private val picksRepository: RoomMediaPicksRepository,
    private val roomsRepository: RoomsRepository,
    private val queueRepository: RoomQueueRepository,
    private val suggestionsRepository: QueueSuggestionsRepository,
    private val scope: CoroutineScope,
) {
    private val watchlistCache = WatchlistRevalidationCache<RoomWatchlistResponse>()

    fun dispose() { watchlistCache.clear() }

    var picks by mutableStateOf<RoomMediaPicks?>(null)
        private set
    var options by mutableStateOf<List<RoomMediaPick>>(emptyList())
        private set
    var selection by mutableStateOf<List<String>>(emptyList())
        private set
    var busy by mutableStateOf(false)
        private set
    var needsReload by mutableStateOf(false)
        private set
    var feedback by mutableStateOf<String?>(null)
        private set
    var failed by mutableStateOf(false)
        private set
    var optionsLoaded by mutableStateOf(false)
        private set

    val dirty: Boolean get() = picks?.let { selection != it.items.map(RoomMediaPick::id) } ?: false
    val canEdit: Boolean get() = picks?.canManage == true && optionsLoaded && !busy && !needsReload

    suspend fun reload() {
        if (busy) return
        busy = true
        feedback = null
        failed = false
        try {
            val result = picksRepository.load(roomId)
            picks = result
            selection = result.items.map(RoomMediaPick::id)
            needsReload = false
            options = emptyList()
            optionsLoaded = false
            if (result.canManage) {
                val list = roomsRepository.listRoomWatchlist(roomId, watchlistCache).items
                check(list.size <= 100 && list.all { it.roomId.equals(roomId, true) })
                options = list.map { it.asMediaPick() }.distinctBy { it.id }
                optionsLoaded = true
            } else watchlistCache.clear()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (e is ApiException && e.status in setOf(401, 403, 404)) {
                watchlistCache.clear()
                picks = null
                options = emptyList()
            }
            failed = true
            feedback = e.message ?: "Room picks could not be loaded."
        } finally {
            busy = false
        }
    }

    fun add(id: String) {
        if (!canEdit || selection.size >= MAX_ROOM_MEDIA_PICKS || id in selection || options.none { it.id == id }) return
        selection = selection + id
    }

    fun remove(id: String) {
        if (canEdit) selection = selection.filterNot { it == id }
    }

    fun move(id: String, direction: Int) {
        if (!canEdit || direction !in setOf(-1, 1)) return
        val index = selection.indexOf(id)
        val target = index + direction
        if (index < 0 || target !in selection.indices) return
        selection = selection.toMutableList().also {
            it[index] = selection[target]
            it[target] = selection[index]
        }
    }

    fun save() {
        val current = picks ?: return
        if (!canEdit || !dirty) return
        val ids = selection.toList()
        busy = true
        scope.launch {
            try {
                val result = picksRepository.update(roomId, ids, current.revision)
                picks = result
                selection = result.items.map(RoomMediaPick::id)
                feedback = "Room picks saved."
                failed = false
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                needsReload = true
                failed = true
                feedback = if (e is ApiException && e.status == 409) "Room picks changed elsewhere. Reload before editing again."
                else "The update could not be confirmed. Reload before editing again."
            } finally {
                busy = false
            }
        }
    }

    fun use(item: RoomMediaPick) {
        val current = picks ?: return
        if (busy || current.items.none { it.id == item.id } || suggestionValidationError(item.sourceUrl, item.title) != null) return
        busy = true
        scope.launch {
            try {
                if (current.canManage) queueRepository.addQueueItem(roomId, item.sourceUrl, item.title)
                else suggestionsRepository.create(roomId, item.sourceUrl, item.title)
                failed = false
                feedback = if (current.canManage) "Added to the playback queue." else "Suggested to the room queue."
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                failed = true
                feedback = e.message ?: "The queue action could not be completed."
            } finally {
                busy = false
            }
        }
    }
}

@Composable
internal fun rememberRoomMediaPicksState(
    roomId: String,
    httpClient: WatchHttpClient,
    roomsRepository: RoomsRepository,
    queueRepository: RoomQueueRepository,
    suggestionsRepository: QueueSuggestionsRepository,
): RoomMediaPicksState {
    val scope = rememberCoroutineScope()
    val accountScope = LocalWatchTabDataCache.current
    val state = remember(accountScope, roomId, httpClient, roomsRepository, queueRepository, suggestionsRepository, scope) {
        RoomMediaPicksState(roomId, RoomMediaPicksRepository(httpClient), roomsRepository, queueRepository, suggestionsRepository, scope)
    }
    DisposableEffect(state) { onDispose { state.dispose() } }
    return state
}
