package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId

internal data class RoomCreationInput(
    val name: String,
    val sourceUrl: String?,
    val sourceTitle: String?,
    val screeningTitle: String?,
    val screeningStartsAt: LocalDateTime?,
    val temporary: Boolean,
)

@Composable
internal fun CreateRoomDialog(
    initialTitle: String,
    initialUrl: String,
    scheduleInitially: Boolean,
    created: Boolean,
    busy: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onCreate: (RoomCreationInput) -> Unit,
) {
    var name by remember(initialTitle) { mutableStateOf(initialTitle) }
    var sourceUrl by remember(initialUrl) { mutableStateOf(initialUrl) }
    var sourceTitle by remember { mutableStateOf("") }
    var schedule by remember { mutableStateOf(scheduleInitially) }
    var temporary by remember { mutableStateOf(false) }
    var screeningTitle by remember { mutableStateOf("") }
    var startsAt by remember { mutableStateOf(LocalDateTime.now().plusHours(1).withSecond(0).withNano(0)) }
    val validScreening = !schedule || (
        screeningTitle.trim().length in 1..120 &&
            startsAt.atZone(ZoneId.systemDefault()).toInstant().isAfter(Instant.now())
        )
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        containerColor = WatchTokens.colorSurface,
        title = { Text(if (created) "Finish scheduling" else "Create room") },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (!created) {
                    WatchTextField(value = name, onValueChange = { name = it }, label = "Room name (1–80 chars)")
                    WatchTextField(value = sourceUrl, onValueChange = { sourceUrl = it }, label = "Optional initial video URL")
                    if (sourceUrl.isNotBlank()) {
                        WatchTextField(value = sourceTitle, onValueChange = { sourceTitle = it }, label = "Optional video title")
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = temporary, onCheckedChange = { temporary = it }, enabled = !busy)
                        Text("Temporary room · expires after 24 hours")
                    }
                    if (temporary) Text("Later screenings will also be removed unless the room is made permanent.")
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = schedule, onCheckedChange = { schedule = it }, enabled = !busy)
                        Text("Schedule a screening")
                    }
                }
                if (schedule) {
                    WatchTextField(value = screeningTitle, onValueChange = { screeningTitle = it }, label = "Screening title")
                    ScreeningDateTimePicker(startsAt, onChange = { startsAt = it }, enabled = !busy)
                }
                if (error != null) WatchBanner(message = error, isError = true)
            }
        },
        confirmButton = {
            WatchPrimaryButton(
                text = if (created) "Retry scheduling" else "Create room",
                enabled = name.trim().length in 1..80 && validScreening,
                busy = busy,
                onClick = {
                    onCreate(
                        RoomCreationInput(
                            name = name.trim(),
                            sourceUrl = sourceUrl.trim().takeIf { it.isNotEmpty() },
                            sourceTitle = sourceTitle.trim().takeIf { it.isNotEmpty() },
                            screeningTitle = screeningTitle.trim().takeIf { schedule },
                            screeningStartsAt = startsAt.takeIf { schedule },
                            temporary = temporary,
                        ),
                    )
                },
            )
        },
        dismissButton = {
            TextButton(enabled = !busy, onClick = onDismiss) { Text(if (created) "Open room" else "Cancel") }
        },
    )
}
