use std::collections::HashSet;

use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::room_capacity::MAX_ROOM_MEMBERS;

use crate::{
    current_config, request_json, request_no_content_json, valid_utc_timestamp, validate_room_id,
    ApiError, DesktopApiState,
};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_room_presence(
    room_id: String,
    client_id: String,
    leave: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&client_id)
        .map_err(|_| ApiError::validation("Presence client identifier is invalid."))?;
    let config = current_config(&state)?;
    request_no_content_json(
        &config,
        Method::POST,
        "presence/heartbeat",
        json!({ "roomId": room_id, "clientId": client_id, "leave": leave }),
    )
    .await?;
    if leave {
        return Ok(Value::Null);
    }
    let response = request_json(
        &config,
        Method::GET,
        &format!("rooms/{room_id}/presence"),
        None,
    )
    .await?;
    validate_room_presence(&response)?;
    Ok(response)
}

fn validate_room_presence(value: &Value) -> Result<(), ApiError> {
    let root = value.as_object().ok_or_else(ApiError::response)?;
    let members = root
        .get("members")
        .and_then(Value::as_array)
        .filter(|members| root.len() == 1 && members.len() <= MAX_ROOM_MEMBERS as usize)
        .ok_or_else(ApiError::response)?;
    let mut seen = HashSet::new();
    for member in members {
        let member = member
            .as_object()
            .filter(|member| member.len() == 7)
            .ok_or_else(ApiError::response)?;
        let id = member
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if validate_room_id(id).is_err() || !seen.insert(id.to_ascii_lowercase()) {
            return Err(ApiError::response());
        }
        let username = member
            .get("username")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !(3..=24).contains(&username.len())
            || !username
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
        {
            return Err(ApiError::response());
        }
        let name = member
            .get("displayName")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if name.trim().is_empty() || name.chars().count() > 50 || name.chars().any(char::is_control)
        {
            return Err(ApiError::response());
        }
        let in_room = member
            .get("inRoom")
            .and_then(Value::as_bool)
            .ok_or_else(ApiError::response)?;
        let hidden = member
            .get("presenceHidden")
            .and_then(Value::as_bool)
            .ok_or_else(ApiError::response)?;
        let status_text = member.get("statusText").ok_or_else(ApiError::response)?;
        if !status_text.is_null()
            && !status_text.as_str().is_some_and(|text| {
                !text.is_empty()
                    && text.trim() == text
                    && text.chars().count() <= 80
                    && !text.chars().any(char::is_control)
            })
        {
            return Err(ApiError::response());
        }
        let presence = member
            .get("presence")
            .and_then(Value::as_object)
            .filter(|presence| presence.len() == 2)
            .ok_or_else(ApiError::response)?;
        let status = presence
            .get("status")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        let last_seen = presence.get("lastSeenAt").ok_or_else(ApiError::response)?;
        if !matches!(status, "online" | "offline")
            || (!last_seen.is_null() && !last_seen.as_str().is_some_and(valid_utc_timestamp))
            || (hidden
                && (in_room
                    || status != "offline"
                    || !last_seen.is_null()
                    || !status_text.is_null()))
        {
            return Err(ApiError::response());
        }
    }
    Ok(())
}
