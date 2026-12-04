use std::collections::HashSet;

use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::room_chat::validate_room_message;
use crate::validation::{valid_utc_timestamp, validate_room_id};
use crate::{current_config, request_json, ApiError, DesktopApiState};

const MAX_ROOM_MESSAGE_PINS: usize = 50;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_room_message_pins(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let response = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/message-pins"),
        None,
    )
    .await?;
    validate_pin_list(response, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_pin_room_message(
    room_id: String,
    message_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&message_id)
        .map_err(|_| ApiError::validation("Message identifier is invalid."))?;
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/message-pins/{message_id}"),
        None,
    )
    .await?;
    validate_pin_mutation(response, &message_id, true)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_unpin_room_message(
    room_id: String,
    message_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&message_id)
        .map_err(|_| ApiError::validation("Message identifier is invalid."))?;
    let response = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("rooms/{room_id}/message-pins/{message_id}"),
        None,
    )
    .await?;
    validate_pin_mutation(response, &message_id, false)
}

fn validate_pin_list(value: Value, expected_room_id: &str) -> Result<Value, ApiError> {
    let response = value
        .as_object()
        .filter(|response| response.len() == 1)
        .ok_or_else(ApiError::response)?;
    let pins = response
        .get("pins")
        .and_then(Value::as_array)
        .filter(|pins| pins.len() <= MAX_ROOM_MESSAGE_PINS)
        .ok_or_else(ApiError::response)?;
    let mut seen_message_ids = HashSet::with_capacity(pins.len());

    for pin in pins {
        let pin = pin
            .as_object()
            .filter(|pin| pin.len() == 2)
            .ok_or_else(ApiError::response)?;
        let message = pin.get("message").ok_or_else(ApiError::response)?;
        validate_room_message(message, expected_room_id)?;
        if !message.get("deletedAt").is_some_and(Value::is_null) {
            return Err(ApiError::response());
        }

        let message_id = message
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !seen_message_ids.insert(message_id.to_ascii_lowercase()) {
            return Err(ApiError::response());
        }

        pin.get("pinnedAt")
            .and_then(Value::as_str)
            .filter(|pinned_at| valid_utc_timestamp(pinned_at))
            .ok_or_else(ApiError::response)?;
    }

    Ok(value)
}

fn validate_pin_mutation(
    value: Value,
    expected_message_id: &str,
    expected_pinned: bool,
) -> Result<Value, ApiError> {
    let mutation = value
        .as_object()
        .filter(|mutation| mutation.len() == 2)
        .ok_or_else(ApiError::response)?;
    let message_id = mutation
        .get("messageId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(message_id).map_err(|_| ApiError::response())?;
    let pinned = mutation
        .get("pinned")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    if !message_id.eq_ignore_ascii_case(expected_message_id) || pinned != expected_pinned {
        return Err(ApiError::response());
    }
    Ok(value)
}
