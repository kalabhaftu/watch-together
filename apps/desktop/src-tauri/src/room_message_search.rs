use std::collections::HashSet;
use std::fmt::Write as FmtWrite;

use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::room_chat::validate_room_message;
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

const ROOM_MESSAGE_SEARCH_LIMIT: usize = 20;
const MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH: usize = 120;
const MAX_ROOM_MESSAGE_SEARCH_CURSOR_LENGTH: usize = 256;

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_search_room_messages(
    room_id: String,
    query: String,
    cursor: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let query = validate_search_query(&query)?;
    if let Some(cursor) = cursor.as_deref() {
        validate_search_cursor(cursor)?;
    }

    let mut path = format!(
        "rooms/{room_id}/messages/search?query={}&limit={ROOM_MESSAGE_SEARCH_LIMIT}",
        encode_query_component(query),
    );
    if let Some(cursor) = cursor {
        path.push_str("&cursor=");
        path.push_str(&cursor);
    }

    let response = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_search_response(response, &room_id)
}

fn validate_search_query(value: &str) -> Result<&str, ApiError> {
    let query = value.trim();
    let character_count = query.chars().count();
    if character_count == 0
        || character_count > MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH
        || query.len() > MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH * 4
        || query
            .chars()
            .any(|character| matches!(character as u32, 0x00..=0x1f | 0x7f))
    {
        return Err(ApiError::validation(
            "Search terms must contain 1 to 120 characters and no control characters.",
        ));
    }
    Ok(query)
}

fn validate_search_cursor(value: &str) -> Result<(), ApiError> {
    if value.is_empty()
        || value.len() > MAX_ROOM_MESSAGE_SEARCH_CURSOR_LENGTH
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
    {
        return Err(ApiError::validation(
            "Room message search cursor is invalid.",
        ));
    }
    Ok(())
}

fn validate_search_response(value: Value, expected_room_id: &str) -> Result<Value, ApiError> {
    let object = value
        .as_object()
        .filter(|object| object.len() == 2)
        .ok_or_else(ApiError::response)?;
    let messages = object
        .get("messages")
        .and_then(Value::as_array)
        .filter(|messages| messages.len() <= ROOM_MESSAGE_SEARCH_LIMIT)
        .ok_or_else(ApiError::response)?;
    let next_cursor = object.get("nextCursor").ok_or_else(ApiError::response)?;
    if !next_cursor.is_null() {
        validate_search_cursor(next_cursor.as_str().ok_or_else(ApiError::response)?)
            .map_err(|_| ApiError::response())?;
        if messages.is_empty() {
            return Err(ApiError::response());
        }
    }

    let mut message_ids = HashSet::with_capacity(messages.len());
    let mut previous_sequence = None;
    for message in messages {
        validate_room_message(message, expected_room_id)?;
        let object = message.as_object().ok_or_else(ApiError::response)?;
        if !object.get("deletedAt").is_some_and(Value::is_null) {
            return Err(ApiError::response());
        }
        let id = object
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?
            .to_ascii_lowercase();
        let sequence = object
            .get("sequence")
            .and_then(Value::as_u64)
            .ok_or_else(ApiError::response)?;
        if !message_ids.insert(id) || previous_sequence.is_some_and(|previous| previous <= sequence)
        {
            return Err(ApiError::response());
        }
        previous_sequence = Some(sequence);
    }

    Ok(value)
}

fn encode_query_component(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.' | b'_' | b'~') {
            encoded.push(char::from(byte));
        } else {
            let _ = write!(encoded, "%{byte:02X}");
        }
    }
    encoded
}
