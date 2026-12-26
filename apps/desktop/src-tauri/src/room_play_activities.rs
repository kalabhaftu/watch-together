use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

const KINDS: &[&str] = &[
    "chess",
    "pool",
    "color-cards",
    "holdem",
    "table-tennis",
    "draw-battle",
    "word",
    "retro-party",
    "party-cards",
    "lawn-bowls",
    "shuffleboard",
    "cornhole",
    "mini-golf",
    "cosmic-kart",
    "blast-arena",
    "piano",
    "whiteboard",
    "web-view",
];

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_room_play_activity_current(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/activities/current"),
        None,
    )
    .await?;
    validate_response(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_room_play_activity_create(
    room_id: String,
    kind: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if !KINDS.contains(&kind.as_str()) {
        return Err(ApiError::validation("Invalid activity."));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/activities"),
        Some(json!({ "kind": kind })),
    )
    .await?;
    validate_response(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_room_play_activity_command(
    room_id: String,
    session_id: String,
    expected_revision: u32,
    command: Value,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&session_id)?;
    let kind = command
        .get("type")
        .and_then(Value::as_str)
        .ok_or_else(|| ApiError::validation("Invalid activity command."))?;
    if !matches!(
        kind,
        "join"
            | "leave"
            | "start"
            | "end"
            | "reset"
            | "chess-move"
            | "shot"
            | "card"
            | "draw-card"
            | "fold"
            | "check"
            | "call"
            | "raise"
            | "stroke"
            | "clear"
            | "undo"
            | "guess"
            | "answer"
            | "vote"
            | "note"
            | "navigate"
            | "arcade-move"
    ) || command.to_string().len() > 32_768
    {
        return Err(ApiError::validation("Invalid activity command."));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/activities/{session_id}/commands"),
        Some(json!({ "expectedRevision": expected_revision, "command": command })),
    )
    .await?;
    validate_response(result)
}

fn validate_response(value: Value) -> Result<Value, ApiError> {
    let response = value
        .as_object()
        .filter(|object| object.len() == 1)
        .ok_or_else(ApiError::response)?;
    let session = response.get("session").ok_or_else(ApiError::response)?;
    if !session.is_null() {
        let session = session.as_object().ok_or_else(ApiError::response)?;
        for key in ["id", "hostId"] {
            validate_room_id(
                session
                    .get(key)
                    .and_then(Value::as_str)
                    .ok_or_else(ApiError::response)?,
            )
            .map_err(|_| ApiError::response())?;
        }
        if !session
            .get("kind")
            .and_then(Value::as_str)
            .is_some_and(|kind| KINDS.contains(&kind))
            || !session
                .get("status")
                .and_then(Value::as_str)
                .is_some_and(|status| matches!(status, "lobby" | "active" | "finished"))
            || !session
                .get("revision")
                .and_then(Value::as_u64)
                .is_some_and(|revision| revision <= u32::MAX as u64)
            || !session
                .get("players")
                .and_then(Value::as_array)
                .is_some_and(|players| players.len() <= 100)
            || !session.contains_key("state")
        {
            return Err(ApiError::response());
        }
    }
    Ok(value)
}
