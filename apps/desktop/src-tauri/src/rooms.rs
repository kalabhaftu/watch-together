use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::{
    current_config, request_empty, request_json, validate_text, ApiError, DesktopApiState,
};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_rooms(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    request_json(&current_config(&state)?, Method::GET, "rooms", None).await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_create_room(
    name: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_text(
        &name,
        1,
        320,
        "Room name is required and must be at most 320 UTF-8 bytes.",
    )?;
    request_json(
        &current_config(&state)?,
        Method::POST,
        "rooms",
        Some(json!({ "name": name })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_room_detail(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}"),
        None,
    )
    .await
}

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

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_create_invite(
    room_id: String,
    expires_in_minutes: Option<u32>,
    max_uses: Option<u32>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if expires_in_minutes.is_some_and(|value| !(1..=10_080).contains(&value)) {
        return Err(ApiError::validation(
            "Invite expiry must be from 1 minute to 7 days.",
        ));
    }
    if max_uses.is_some_and(|value| !(1..=50).contains(&value)) {
        return Err(ApiError::validation(
            "Invite use limit must be from 1 to 50.",
        ));
    }

    let mut body = serde_json::Map::new();
    if let Some(value) = expires_in_minutes {
        body.insert("expiresInMinutes".into(), json!(value));
    }
    if let Some(value) = max_uses {
        body.insert("maxUses".into(), json!(value));
    }
    request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/invites"),
        Some(Value::Object(body)),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_join_invite(
    token: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if token.len() != 43
        || !token
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    {
        return Err(ApiError::validation("Invite token is invalid."));
    }
    request_json(
        &current_config(&state)?,
        Method::POST,
        "rooms/join",
        Some(json!({ "token": token })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_leave_room(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    request_empty(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/leave"),
    )
    .await?;
    Ok(Value::Null)
}

pub(crate) fn validate_message_content(value: &str) -> Result<(), ApiError> {
    let characters = value.chars().count();
    if value.trim().is_empty() || value.contains('\0') || characters > 2_000 || value.len() > 8_000
    {
        return Err(ApiError::validation(
            "Messages must contain 1 to 2,000 characters.",
        ));
    }
    Ok(())
}

pub(crate) fn validate_message_cursor(value: &str) -> Result<(), ApiError> {
    if value.is_empty()
        || value.len() > 128
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    {
        return Err(ApiError::validation("Message cursor is invalid."));
    }
    Ok(())
}

fn validate_message_page(value: Value, room_id: &str) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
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

fn validate_room_message(value: &Value, expected_room_id: &str) -> Result<(), ApiError> {
    let message = value.as_object().ok_or_else(ApiError::response)?;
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
    validate_message_content(content).map_err(|_| ApiError::response())?;

    let _created_at = message
        .get("createdAt")
        .and_then(Value::as_str)
        .filter(|value| value.len() <= 40 && value.contains('T') && value.ends_with('Z'))
        .ok_or_else(ApiError::response)?;

    let sender = message
        .get("sender")
        .and_then(Value::as_object)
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

pub(crate) fn validate_room_id(value: &str) -> Result<(), ApiError> {
    let bytes = value.as_bytes();
    if bytes.len() != 36
        || !bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            _ => byte.is_ascii_hexdigit(),
        })
    {
        return Err(ApiError::validation("Room identifier is invalid."));
    }
    Ok(())
}
