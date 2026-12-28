package com.watch.app.feature.rooms

import com.watch.app.core.design.WatchColors

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomScreening
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

@Composable
internal fun RoomScreeningsToolPanel(
    roomId: String,
    roomName: String,
    isOwner: Boolean,
    repository: RoomsRepository,
    onFeedback: (String, Boolean) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var screenings by remember(roomId) { mutableStateOf<List<RoomScreening>>(emptyList()) }
    var title by remember(roomId) { mutableStateOf("") }
    var startsAt by remember(roomId) { mutableStateOf(LocalDateTime.now().plusHours(1).withSecond(0).withNano(0)) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var loading by remember(roomId) { mutableStateOf(true) }
    var visibleCount by remember(roomId) { mutableIntStateOf(SCREENING_PAGE_SIZE) }
    var cancelTarget by remember(roomId) { mutableStateOf<RoomScreening?>(null) }
    var pendingCalendar by remember { mutableStateOf<String?>(null) }
    val exportCalendar = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/calendar")) { uri ->
        val calendar = pendingCalendar
        pendingCalendar = null
        if (uri != null && calendar != null) {
            scope.launch {
                val result = withContext(Dispatchers.IO) {
                    runCatching {
                        context.contentResolver.openOutputStream(uri)?.use { it.write(calendar.toByteArray(Charsets.UTF_8)) }
                            ?: error("Could not open the selected document.")
                    }
                }
                result.onSuccess { onFeedback("Calendar saved.", false) }
                    .onFailure { onFeedback(it.message ?: "Could not save calendar.", true) }
            }
        }
    }
    suspend fun reload() {
        loading = true
        try {
            screenings = repository.listScreenings(roomId)
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            onFeedback(error.message ?: "Could not load screenings.", true)
        } finally {
            loading = false
        }
    }
    fun mutate(action: suspend () -> Unit) {
        if (busy) return
        busy = true
        scope.launch {
            try {
                action()
                reload()
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                onFeedback(error.message ?: "Could not update screening.", true)
            } finally {
                busy = false
            }
        }
    }
    LaunchedEffect(roomId) { reload() }
    val upcoming = rememberUpcomingRoomScreenings(screenings)
    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (isOwner) {
            item {
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Schedule screening", style = MaterialTheme.typography.titleMedium)
                        WatchTextField(value = title, onValueChange = { title = it }, label = "Screening title")
                        ScreeningDateTimePicker(startsAt, onChange = { startsAt = it }, enabled = !busy && !loading)
                        WatchPrimaryButton(
                            text = "Schedule",
                            enabled = !busy && !loading && title.trim().length in 1..120 && startsAt.atZone(ZoneId.systemDefault()).toInstant().isAfter(Instant.now()),
                            onClick = {
                                val instant = startsAt.atZone(ZoneId.systemDefault()).toInstant()
                                mutate {
                                    repository.createScreening(roomId, title.trim(), instant.toString())
                                    title = ""
                                    onFeedback("Screening scheduled.", false)
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
        }
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text("Upcoming screenings", style = MaterialTheme.typography.titleMedium)
                TextButton(enabled = !busy && !loading, onClick = { scope.launch { reload() } }) {
                    Text(if (loading) "Refreshing…" else "Refresh")
                }
            }
        }
        roomScreeningList(
            screenings = upcoming,
            visibleCount = visibleCount,
            loading = loading,
            isOwner = isOwner,
            busy = busy || loading,
            onRespond = { screening, response ->
                mutate { repository.rsvpScreening(roomId, screening.id, response) }
            },
            onCalendar = { screening ->
                pendingCalendar = screeningCalendar(screening, roomName)
                exportCalendar.launch("watch-screening-${screening.id}.ics")
            },
            onCancel = { cancelTarget = it },
            onShowMore = { visibleCount += SCREENING_PAGE_SIZE },
        )
    }
    cancelTarget?.let { screening ->
        AlertDialog(
            onDismissRequest = { cancelTarget = null },
            title = { Text("Cancel screening?") },
            text = { Text(screening.title) },
            confirmButton = {
                TextButton(onClick = {
                    cancelTarget = null
                    mutate { repository.cancelScreening(roomId, screening.id) }
                }) { Text("Cancel screening") }
            },
            dismissButton = { TextButton(onClick = { cancelTarget = null }) { Text("Keep") } },
        )
    }
}

@Composable
internal fun ScreeningDateTimePicker(
    value: LocalDateTime,
    onChange: (LocalDateTime) -> Unit,
    enabled: Boolean = true,
) {
    val context = LocalContext.current
    val dateFormat = remember { DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT) }
    Text(value.format(dateFormat), color = WatchColors.textSecondary)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        TextButton(enabled = enabled, onClick = {
            DatePickerDialog(context, { _, year, month, day ->
                onChange(java.time.LocalDate.of(year, month + 1, day).atTime(value.toLocalTime()))
            }, value.year, value.monthValue - 1, value.dayOfMonth).apply {
                datePicker.minDate = System.currentTimeMillis()
            }.show()
        }) { Text("Choose date") }
        TextButton(enabled = enabled, onClick = {
            TimePickerDialog(context, { _, hour, minute ->
                onChange(value.withHour(hour).withMinute(minute))
            }, value.hour, value.minute, android.text.format.DateFormat.is24HourFormat(context)).show()
        }) { Text("Choose time") }
    }
}
