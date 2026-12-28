package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomScreening
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchSurfaceCard
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

internal const val SCREENING_PAGE_SIZE = 10

@Composable
internal fun rememberUpcomingRoomScreenings(screenings: List<RoomScreening>): List<RoomScreening> {
    val scheduled = remember(screenings) {
        screenings.filter { it.status == "scheduled" }.mapNotNull { screening ->
            runCatching { screening to Instant.parse(screening.startsAt).toEpochMilli() }.getOrNull()
        }
    }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(scheduled) {
        while (true) {
            now = System.currentTimeMillis()
            val nextStart = scheduled.asSequence().map { it.second }.filter { it > now }.minOrNull() ?: break
            delay((nextStart - now).coerceIn(1L, 60_000L))
        }
    }
    return remember(scheduled, now) { scheduled.filter { it.second > now }.map { it.first } }
}

internal fun LazyListScope.roomScreeningList(
    screenings: List<RoomScreening>,
    visibleCount: Int,
    loading: Boolean,
    isOwner: Boolean,
    busy: Boolean,
    onRespond: (RoomScreening, String) -> Unit,
    onCalendar: (RoomScreening) -> Unit,
    onCancel: (RoomScreening) -> Unit,
    onShowMore: () -> Unit,
) {
    if (screenings.isEmpty() && !loading) {
        item { Text("No upcoming screenings.", color = WatchColors.textSecondary) }
    }
    items(screenings.take(visibleCount), key = { it.id }) { screening ->
        RoomScreeningCard(
            screening = screening,
            isOwner = isOwner,
            busy = busy,
            onRespond = { onRespond(screening, it) },
            onCalendar = { onCalendar(screening) },
            onCancel = { onCancel(screening) },
        )
    }
    if (screenings.size > visibleCount) {
        item { TextButton(onClick = onShowMore) { Text("Show more") } }
    }
}

@Composable
private fun RoomScreeningCard(
    screening: RoomScreening,
    isOwner: Boolean,
    busy: Boolean,
    onRespond: (String) -> Unit,
    onCalendar: () -> Unit,
    onCancel: () -> Unit,
) {
    val dateFormat = remember { DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT) }
    val localTime = remember(screening.startsAt, dateFormat) {
        runCatching {
            Instant.parse(screening.startsAt).atZone(ZoneId.systemDefault()).toLocalDateTime().format(dateFormat)
        }.getOrDefault(screening.startsAt)
    }
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(screening.title, fontWeight = FontWeight.SemiBold)
            Text(localTime, style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary)
            Text(
                "Going: ${screening.counts["going"] ?: 0} · Maybe: ${screening.counts["maybe"] ?: 0}",
                style = MaterialTheme.typography.bodySmall,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("going" to "Going", "maybe" to "Maybe", "declined" to "Not going").forEach { (value, label) ->
                    FilterChip(
                        selected = screening.rsvp == value,
                        enabled = !busy,
                        onClick = { onRespond(value) },
                        label = { Text(label) },
                    )
                }
            }
            TextButton(enabled = !busy, onClick = onCalendar) { Text("Save to calendar") }
            if (isOwner) WatchDangerButton(text = "Cancel screening", enabled = !busy, onClick = onCancel)
        }
    }
}
