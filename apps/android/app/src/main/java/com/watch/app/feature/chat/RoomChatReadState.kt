package com.watch.app.feature.chat

import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalWindowInfo
import com.watch.app.core.contracts.RoomMessage
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

/** Read positions advance only while the latest message is visible in the focused window. */
@Composable
internal fun rememberRoomChatReadCounts(
    roomId: String,
    accountId: String,
    messages: List<RoomMessage>,
    listState: LazyListState,
    viewing: Boolean,
    refreshSignal: Int,
    reads: RoomMessageReads,
): Map<String, Int> {
    val focused = LocalWindowInfo.current.isWindowFocused
    val visible = viewing && focused
    val latest = messages.filter { it.deletedAt == null }.maxByOrNull { it.sequence }
    val atLatest by remember(listState, latest?.id) {
        derivedStateOf {
            latest != null && !listState.canScrollForward &&
                listState.layoutInfo.visibleItemsInfo.any { it.key == "message:${latest.id}" }
        }
    }
    var acknowledged by remember(roomId, accountId) { mutableLongStateOf(-1L) }
    LaunchedEffect(roomId, accountId, latest?.id, visible, atLatest) {
        if (!visible || !atLatest || latest == null || latest.sequence <= acknowledged) return@LaunchedEffect
        delay(700)
        while (isActive) {
            try {
                val sequence = reads.mark(roomId, latest.id, accountId)
                if (sequence >= latest.sequence) acknowledged = maxOf(acknowledged, sequence)
                break
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                if (e.status != null && e.status != 429 && e.status < 500) break
            } catch (_: java.io.IOException) {
                // Retry transient connection failures while the conversation remains visible.
            } catch (_: IllegalArgumentException) {
                break
            }
            delay(10_000)
        }
    }

    val ownIds = remember(messages, accountId) {
        messages.filter { it.deletedAt == null && it.sender.userId.equals(accountId, true) }
            .takeLast(50).map { it.id.lowercase() }
    }
    var counts by remember(roomId, accountId, ownIds) { mutableStateOf(emptyMap<String, Int>()) }
    LaunchedEffect(roomId, accountId, ownIds, visible, refreshSignal) {
        if (!visible || ownIds.isEmpty()) return@LaunchedEffect
        if (refreshSignal != 0) delay(750)
        while (isActive) {
            try {
                counts = reads.counts(roomId, ownIds)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // The next refresh can retry without interrupting chat.
            }
            delay(15_000)
        }
    }
    return counts
}
