use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

fn valid_username(value: &str) -> bool {
    (3..=24).contains(&value.len())
        && value
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
}

fn validate_response(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    let count = object
        .get("deletedCount")
        .and_then(Value::as_u64)
        .ok_or_else(ApiError::response)?;
    let more = object
        .get("hasMore")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    if object.len() != 2 || count > 500 || (more && count != 500) {
        return Err(ApiError::response());
    }
    Ok(value)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_clear_room_chat(
    room_id: String,
    username: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if username
        .as_deref()
        .is_some_and(|value| !valid_username(value))
    {
        return Err(ApiError::validation("Username is invalid."));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/chat-clear"),
        Some(json!({ "username": username })),
    )
    .await?;
    validate_response(result)
}
