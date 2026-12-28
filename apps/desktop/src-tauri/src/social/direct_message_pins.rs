use std::collections::HashSet;

use reqwest::Method;
use serde_json::Value;
use tauri::State;

use super::direct_message_validation::validate_direct_message;
use crate::validation::{valid_utc_timestamp, validate_room_id};
use crate::{current_config, request_json, ApiError, DesktopApiState};

const MAX_DIRECT_MESSAGE_PINS: usize = 50;

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_list_direct_message_pins(
    conversation_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("direct-messages/conversations/{conversation_id}/pins"),
        None,
    )
    .await?;
    let pins = result
        .as_object()
        .filter(|object| object.len() == 1)
        .and_then(|object| object.get("pins"))
        .and_then(Value::as_array)
        .filter(|pins| pins.len() <= MAX_DIRECT_MESSAGE_PINS)
        .ok_or_else(ApiError::response)?;
    let mut ids = HashSet::with_capacity(pins.len());
    for pin in pins {
        let pin = pin
            .as_object()
            .filter(|pin| pin.len() == 2)
            .ok_or_else(ApiError::response)?;
        let message = pin.get("message").ok_or_else(ApiError::response)?;
        validate_direct_message(message, &conversation_id)?;
        if !message.get("deletedAt").is_some_and(Value::is_null) {
            return Err(ApiError::response());
        }
        let id = message
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !ids.insert(id.to_ascii_lowercase())
            || !pin
                .get("pinnedAt")
                .and_then(Value::as_str)
                .is_some_and(valid_utc_timestamp)
        {
            return Err(ApiError::response());
        }
    }
    Ok(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_set_direct_message_pin(
    conversation_id: String,
    message_id: String,
    pinned: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    validate_room_id(&message_id)
        .map_err(|_| ApiError::validation("Message identifier is invalid."))?;
    let result = request_json(
        &current_config(&state)?,
        if pinned { Method::POST } else { Method::DELETE },
        &format!("direct-messages/conversations/{conversation_id}/pins/{message_id}"),
        None,
    )
    .await?;
    let mutation = result
        .as_object()
        .filter(|object| object.len() == 2)
        .ok_or_else(ApiError::response)?;
    if !mutation
        .get("messageId")
        .and_then(Value::as_str)
        .is_some_and(|id| id.eq_ignore_ascii_case(&message_id))
        || mutation.get("pinned").and_then(Value::as_bool) != Some(pinned)
    {
        return Err(ApiError::response());
    }
    Ok(result)
}
