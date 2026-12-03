use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::{validate_message_content, validate_message_cursor, validate_room_id};
use crate::{current_config, request_json, valid_utc_timestamp, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_room_messages(
    room_id: String,
    cursor: Option<String>,
    after: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if cursor.is_some() && after.is_some() {
        return Err(ApiError::validation(
            "Use either a history cursor or a message update cursor, not both.",
        ));
    }
    let mut path = format!("rooms/{room_id}/messages?limit=50");
    if let Some(value) = cursor {
        validate_message_cursor(&value)?;
        path.push_str("&cursor=");
        path.push_str(&value);
    }
    if let Some(value) = after {
        validate_message_cursor(&value)?;
        path.push_str("&after=");
        path.push_str(&value);
    }

    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_message_page(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_post_room_message(
    room_id: String,
    content: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_message_content(&content)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/messages"),
        Some(json!({ "content": content })),
    )
    .await?;
    let message = result
        .get("message")
        .cloned()
        .ok_or_else(ApiError::response)?;
    validate_room_message(&message, &room_id)?;
    Ok(json!({ "message": message }))
}

pub(crate) fn validate_message_page(value: Value, room_id: &str) -> Result<Value, ApiError> {
    let object = value
        .as_object()
        .filter(|object| object.len() == 3)
        .ok_or_else(ApiError::response)?;
    let messages = object
        .get("messages")
        .and_then(Value::as_array)
        .filter(|messages| messages.len() <= 50)
        .ok_or_else(ApiError::response)?;
    let next_cursor = object.get("nextCursor").ok_or_else(ApiError::response)?;
    if !next_cursor.is_null() {
        validate_message_cursor(next_cursor.as_str().ok_or_else(ApiError::response)?)
            .map_err(|_| ApiError::response())?;
    }
    validate_message_cursor(
        object
            .get("latestCursor")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;

    for message in messages {
        validate_room_message(message, room_id)?;
    }
    Ok(value)
}

pub(crate) fn validate_room_message(value: &Value, expected_room_id: &str) -> Result<(), ApiError> {
    let message = value
        .as_object()
        .filter(|message| message.len() == 8)
        .ok_or_else(ApiError::response)?;
    let id = message
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;

    let room_id = message
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !room_id.eq_ignore_ascii_case(expected_room_id) {
        return Err(ApiError::response());
    }
    validate_room_id(room_id).map_err(|_| ApiError::response())?;

    let _sequence = message
        .get("sequence")
        .and_then(Value::as_u64)
        .filter(|sequence| *sequence > 0 && *sequence <= 9_007_199_254_740_991)
        .ok_or_else(ApiError::response)?;

    let content = message
        .get("content")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let deleted_at = message.get("deletedAt").ok_or_else(ApiError::response)?;
    if deleted_at.is_null() {
        validate_message_content(content).map_err(|_| ApiError::response())?;
    } else if !content.is_empty() {
        return Err(ApiError::response());
    }

    let _created_at = message
        .get("createdAt")
        .and_then(Value::as_str)
        .filter(|value| valid_utc_timestamp(value))
        .ok_or_else(ApiError::response)?;

    let edited_at = message.get("editedAt").ok_or_else(ApiError::response)?;
    if !(edited_at.is_null() || edited_at.as_str().is_some_and(valid_utc_timestamp))
        || !(deleted_at.is_null() || deleted_at.as_str().is_some_and(valid_utc_timestamp))
    {
        return Err(ApiError::response());
    }

    let sender = message
        .get("sender")
        .and_then(Value::as_object)
        .filter(|sender| sender.len() == 3)
        .ok_or_else(ApiError::response)?;
    let sender_id = sender
        .get("userId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(sender_id).map_err(|_| ApiError::response())?;
    let _username = sender
        .get("username")
        .and_then(Value::as_str)
        .filter(|value| {
            (3..=24).contains(&value.len())
                && value
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
        })
        .ok_or_else(ApiError::response)?;
    let _display_name = sender
        .get("displayName")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty() && value.chars().count() <= 50)
        .ok_or_else(ApiError::response)?;
    Ok(())
}
