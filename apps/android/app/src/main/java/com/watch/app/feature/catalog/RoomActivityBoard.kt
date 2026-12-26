package com.watch.app.feature.catalog

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

@Composable
internal fun RoomActivityBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    when (state.text("type")) {
        "chess" -> ActivityChessBoard(session, state, disabled, command)
        "table" -> ActivityTable(session, state, disabled, command)
        "arcade" -> ArcadeBoard(session, state, disabled, command)
        "cards" -> ActivityCardBoard(session, state, disabled, command)
        "whiteboard", "drawing" -> {
            if (state.text("type") == "drawing") Text("Round ${state.text("round")} · ${state.text("prompt") ?: "Guess the drawing"}")
            ActivityDrawing(state, disabled || (state.text("type") == "drawing" && state.text("turnId") != session.viewerId), command)
            if (state.text("type") == "drawing") ActivityGuess(state, disabled, command)
        }
        "word" -> ActivityGuess(state, disabled || state.text("turnId") != session.viewerId, command)
        "party" -> PartyBoard(session, state, disabled, command)
        "piano" -> PianoBoard(session, state, disabled, command)
        "web-view" -> SharedLinkBoard(state, disabled, command)
        else -> Text("This activity state is not supported by this version of Watch.")
    }
}

@Composable
private fun ActivityGuess(state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    var text by remember { mutableStateOf("") }
    val word = state.text("type") == "word"
    if (word) Text("${state.text("pattern")} · ${state.text("remaining")} misses left")
    WatchTextField(text, { text = it.take(80) }, if (word) "Letter or word" else "Enter guess")
    WatchPrimaryButton("Guess", { command(activityCommand("guess") { put("text", text.trim()) }); text = "" }, enabled = !disabled && text.isNotBlank())
    if (word) WatchSecondaryButton("Guess word", { command(activityCommand("answer") { put("text", text.trim()) }); text = "" }, enabled = !disabled && text.isNotBlank())
}

@Composable
private fun PartyBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    Text("Round ${state.text("round")} · ${state.text("phase")}")
    Text(state.text("prompt").orEmpty(), style = MaterialTheme.typography.titleMedium)
    val swatch = state.text("swatch")
    if (swatch != null) {
        val color = runCatching { Color(android.graphics.Color.parseColor(swatch)) }.getOrNull()
        if (color != null) Box(Modifier.fillMaxWidth().aspectRatio(3f).background(color))
    }
    val options = (state["options"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty()
    options.forEach { option -> WatchSecondaryButton(option, { command(activityCommand("answer") { put("text", option) }) }, enabled = !disabled) }
    if (state.text("phase") == "vote") session.players.forEach { player ->
        val answer = (state["submissions"] as? JsonObject)?.text(player.id).orEmpty()
        WatchSecondaryButton("${player.name}: $answer", { command(activityCommand("vote") { put("playerId", player.id) }) }, enabled = !disabled)
    }
}

@Composable
private fun SharedLinkBoard(state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    var url by remember { mutableStateOf("") }
    var openError by remember { mutableStateOf(false) }
    val validUrl = safeSharedActivityUrl(url.trim())
    WatchTextField(url, { url = it.take(2048) }, "HTTPS link")
    WatchPrimaryButton("Share link", { validUrl?.let { command(activityCommand("navigate") { put("url", it) }) } }, enabled = !disabled && validUrl != null)
    val rawShared = state.text("url")
    val shared = rawShared?.let(::safeSharedActivityUrl)
    if (rawShared != null && shared == null) Text("The shared link is invalid.")
    if (shared != null) {
        val context = androidx.compose.ui.platform.LocalContext.current
        WatchSecondaryButton("Open shared link", {
            try {
                context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(shared)))
                openError = false
            } catch (_: android.content.ActivityNotFoundException) {
                openError = true
            } catch (_: SecurityException) {
                openError = true
            }
        })
        if (openError) Text("No application could open this link.")
    }
}

/** Matches the room activity contract's public HTTPS URL restrictions. */
private fun safeSharedActivityUrl(value: String): String? {
    if (value.isEmpty() || value.length > 2048 || value.any { it.code < 32 || it.code == 127 }) return null
    val url = value.toHttpUrlOrNull() ?: return null
    val host = url.host.lowercase()
    val numericHost = Regex("(?:0x[0-9a-f]+|[0-9]+)(?:\\.(?:0x[0-9a-f]+|[0-9]+))*", RegexOption.IGNORE_CASE)
    if (!url.isHttps || url.username.isNotEmpty() || url.password.isNotEmpty() || url.port != 443 ||
        '.' !in host || ':' in host || numericHost.matches(host) ||
        listOf(".localhost", ".local", ".internal", ".test", ".invalid").any { host.endsWith(it) }) return null
    return url.toString()
}
