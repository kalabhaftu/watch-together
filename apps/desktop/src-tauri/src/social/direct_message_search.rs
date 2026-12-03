use std::fmt::Write as _;

use reqwest::Method;
use serde_json::Value;
use tauri::State;

use super::direct_message_validation::validate_direct_message;
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

const SEARCH_LIMIT: usize = 20;
const MAX_QUERY_LENGTH: usize = 120;
const MAX_CURSOR_LENGTH: usize = 256;

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_search_direct_messages(
    conversation_id: String,
    query: String,
    cursor: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    let query = query.trim();
    let query_length = query.chars().count();
    if query_length == 0
        || query_length > MAX_QUERY_LENGTH
        || query.len() > MAX_QUERY_LENGTH * 4
        || query
            .chars()
            .any(|character| character <= '\u{001f}' || character == '\u{007f}')
    {
        return Err(ApiError::validation(
            "Search terms must contain 1 to 120 characters.",
        ));
    }
    if cursor
        .as_deref()
        .is_some_and(|value| !valid_search_cursor(value))
    {
        return Err(ApiError::validation("Message search cursor is invalid."));
    }

    let mut path = format!(
        "direct-messages/conversations/{conversation_id}/messages/search?query={}&limit={SEARCH_LIMIT}",
        encode_query_component(query)
    );
    if let Some(cursor) = cursor {
        path.push_str("&cursor=");
        path.push_str(&cursor);
    }
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_search_response(result, &conversation_id)
}

fn encode_query_component(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            encoded.push(char::from(byte));
        } else {
            let _ = write!(&mut encoded, "%{byte:02X}");
        }
    }
    encoded
}

fn valid_search_cursor(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= MAX_CURSOR_LENGTH
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
}

fn validate_search_response(value: Value, conversation_id: &str) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 2 {
        return Err(ApiError::response());
    }
    let messages = object
        .get("messages")
        .and_then(Value::as_array)
        .filter(|messages| messages.len() <= SEARCH_LIMIT)
        .ok_or_else(ApiError::response)?;
    let next_cursor = object.get("nextCursor").ok_or_else(ApiError::response)?;
    if !next_cursor.is_null()
        && (!next_cursor.as_str().is_some_and(valid_search_cursor) || messages.is_empty())
    {
        return Err(ApiError::response());
    }

    let mut previous_sequence = u64::MAX;
    let mut message_ids = Vec::with_capacity(messages.len());
    for message in messages {
        validate_direct_message(message, conversation_id)?;
        if !message.get("deletedAt").is_some_and(Value::is_null) {
            return Err(ApiError::response());
        }
        let sequence = message
            .get("sequence")
            .and_then(Value::as_u64)
            .ok_or_else(ApiError::response)?;
        if sequence >= previous_sequence {
            return Err(ApiError::response());
        }
        previous_sequence = sequence;
        let id = message
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?
            .to_ascii_lowercase();
        if message_ids.contains(&id) {
            return Err(ApiError::response());
        }
        message_ids.push(id);
    }
    Ok(value)
}
