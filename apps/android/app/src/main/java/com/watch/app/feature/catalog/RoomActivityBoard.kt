package com.watch.app.feature.catalog

import androidx.compose.runtime.Composable
import androidx.compose.material3.Text
import kotlinx.serialization.json.JsonObject

@Composable
internal fun RoomActivityBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit, boardPending: Boolean = false) {
    when (state.text("type")) {
        "chess" -> ActivityChessBoard(session, state, disabled, command)
        "table" -> ActivityTable(session, state, disabled, command)
        "arcade" -> ArcadeBoard(session, state, disabled, command)
        "cards" -> ActivityCardBoard(session, state, disabled, command)
        "whiteboard", "drawing" -> ActivityDrawingGame(session, state, disabled, command, boardPending)
        "word" -> ActivityWordBoard(session, state, disabled, command)
        "party" -> PartyBoard(session, state, disabled, command)
        "piano" -> PianoBoard(session, state, disabled, command)
        "web-view" -> SharedLinkBoard(state, disabled, command)
        else -> Text("This activity state is not supported by this version of Watch.")
    }
}
