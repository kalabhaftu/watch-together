package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import com.watch.app.core.design.WatchPrimaryButton
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

internal fun JsonObject.point(): Offset = Offset(number("x") ?: 0f, number("y") ?: 0f)

@Composable
internal fun ActivityTable(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    var direction by remember(session.id) { mutableFloatStateOf(0f) }
    var power by remember(session.id) { mutableFloatStateOf(70f) }
    val pieces = state.objects("pieces")
    val origin = (pieces.find { it.text("id") == session.viewerId }
        ?: pieces.find { it.text("kind") in setOf("cue", "ball", "launch") })?.point()
    val canShoot = !disabled && state.text("turnId") == session.viewerId && origin != null
    val aim = origin?.let { tableAimEndpoint(it, direction, session.kind == "table-tennis") }
    val validAim = origin != null && aim != null && (aim - origin).getDistance() >= 1f

    Text(state.text("turnId")?.let { id -> "Turn · ${session.players.find { it.id == id }?.name ?: "Player"}" }
        ?: "Game finished", style = MaterialTheme.typography.titleMedium)
    Text(if (canShoot) "Tap or drag on the table to aim" else "Waiting for the next shot",
        style = MaterialTheme.typography.bodySmall)
    ActivityTableCanvas(session.kind, state, pieces, origin, aim, canShoot) { point ->
        if (origin != null) tableAimDirection(origin, point)?.let { direction = it }
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text("Direction")
        Text("${direction.toInt()}°")
    }
    Slider(direction, { direction = it }, valueRange = 0f..359f, enabled = canShoot)
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text("Power")
        Text("${power.toInt()}%")
    }
    Slider(power, { power = it }, valueRange = 1f..100f, enabled = canShoot)
    WatchPrimaryButton("Take shot", {
        if (canShoot && validAim && origin != null && aim != null) {
            command(activityCommand("shot") {
                put("from", buildJsonObject { put("x", origin.x); put("y", origin.y) })
                put("to", buildJsonObject { put("x", aim.x); put("y", aim.y) })
                put("power", power.toInt().coerceIn(1, 100))
            })
        }
    }, enabled = canShoot && validAim)
    val scores = state["scores"] as? JsonObject
    if (scores != null) Text(scores.keys.joinToString(" · ") { id ->
        "${session.players.find { it.id == id }?.name ?: id}: ${scores.text(id)}"
    })
}
