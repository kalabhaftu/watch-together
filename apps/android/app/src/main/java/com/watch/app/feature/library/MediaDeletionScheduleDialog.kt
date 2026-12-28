package com.watch.app.feature.library

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.text.format.DateFormat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.MediaAsset
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.launch
import kotlinx.serialization.SerializationException
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.temporal.ChronoUnit

private fun displaySchedule(timestamp: String): String = runCatching {
    DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM).withZone(ZoneId.systemDefault())
        .format(Instant.parse(timestamp))
}.getOrDefault("Unknown time")

@Composable
internal fun ScheduledDeletionLabel(timestamp: String) {
    Text("Deletion scheduled for ${remember(timestamp) { displaySchedule(timestamp) }}", style = androidx.compose.material3.MaterialTheme.typography.bodySmall)
}

@Composable
internal fun MediaDeletionScheduleDialog(
    asset: MediaAsset,
    schedules: MediaDeletionScheduleRepository,
    onDismiss: () -> Unit,
    onSaved: (Boolean) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val zone = remember { ZoneId.systemDefault() }
    var selected by remember(asset.id) {
        mutableStateOf(
            asset.deleteAt?.let { runCatching { Instant.parse(it).atZone(zone).toLocalDateTime() }.getOrNull() }
                ?: LocalDateTime.now(zone).plusDays(1).truncatedTo(ChronoUnit.MINUTES),
        )
    }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    fun save(instant: Instant?) {
        if (busy) return
        val now = Instant.now()
        if (instant != null && (instant < now.plusSeconds(60) || instant > now.plus(365, ChronoUnit.DAYS))) {
            error = "Choose a time between 1 minute and 365 days from now."
            return
        }
        busy = true
        error = null
        scope.launch {
            try {
                schedules.update(asset.id, instant)
                onSaved(instant != null)
            } catch (e: ApiException) {
                error = e.message
            } catch (_: SerializationException) {
                error = "The deletion schedule could not be confirmed. Refresh the library."
            } finally {
                busy = false
            }
        }
    }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        containerColor = WatchTokens.colorSurface,
        title = { Text("Schedule deletion") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Permanently delete ${asset.fileName} and its processed files at the selected local time.")
                asset.deleteAt?.let { Text("Currently scheduled for ${displaySchedule(it)}.") }
                Text(selected.format(DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM)))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(enabled = !busy, onClick = {
                        DatePickerDialog(context, { _, year, month, day ->
                            selected = LocalDateTime.of(LocalDate.of(year, month + 1, day), selected.toLocalTime())
                        }, selected.year, selected.monthValue - 1, selected.dayOfMonth).show()
                    }) { Text("Choose date") }
                    TextButton(enabled = !busy, onClick = {
                        TimePickerDialog(context, { _, hour, minute ->
                            selected = LocalDateTime.of(selected.toLocalDate(), LocalTime.of(hour, minute))
                        }, selected.hour, selected.minute, DateFormat.is24HourFormat(context)).show()
                    }) { Text("Choose time") }
                }
                error?.let { Text(it) }
                if (asset.deleteAt != null) {
                    TextButton(enabled = !busy, onClick = { save(null) }) { Text("Remove schedule") }
                }
            }
        },
        confirmButton = { WatchDangerButton(text = "Schedule deletion", busy = busy, onClick = { save(selected.atZone(zone).toInstant()) }) },
        dismissButton = { TextButton(enabled = !busy, onClick = onDismiss) { Text("Cancel") } },
    )
}
