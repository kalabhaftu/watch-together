use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::room_chat::{validate_message_page, validate_room_message};
use crate::validation::{validate_message_content, validate_room_id};
use crate::{current_config, request_json, request_no_content, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_edit_room_message(
    room_id: String,
    message_id: String,
    content: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&message_id)?;
    validate_room_id(&expected_account_id)?;
    validate_message_content(&content)?;
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("rooms/{room_id}/messages/{message_id}"),
        Some(json!({ "content": content, "expectedAccountId": expected_account_id })),
    )
    .await?;
    let object = result
        .as_object()
        .filter(|object| object.len() == 1)
        .ok_or_else(ApiError::response)?;
    let message = object.get("message").ok_or_else(ApiError::response)?;
    validate_room_message(message, &room_id)?;
    if !message
        .get("id")
        .and_then(Value::as_str)
        .is_some_and(|id| id.eq_ignore_ascii_case(&message_id))
        || !message
            .get("sender")
            .and_then(Value::as_object)
            .and_then(|sender| sender.get("userId"))
            .and_then(Value::as_str)
            .is_some_and(|user_id| user_id.eq_ignore_ascii_case(&expected_account_id))
    {
        return Err(ApiError::response());
    }
    Ok(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_delete_room_message(
    room_id: String,
    message_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&message_id)?;
    request_no_content(
        &current_config(&state)?,
        Method::DELETE,
        &format!("rooms/{room_id}/messages/{message_id}"),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_room_message_changes(
    room_id: String,
    message_ids: Vec<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if message_ids.is_empty() || message_ids.len() > 50 {
        return Err(ApiError::validation(
            "Refresh between 1 and 50 room-message identifiers at a time.",
        ));
    }
    let mut normalized_ids = Vec::with_capacity(message_ids.len());
    for message_id in &message_ids {
        validate_room_id(message_id)?;
        let normalized = message_id.to_ascii_lowercase();
        if normalized_ids.contains(&normalized) {
            return Err(ApiError::validation(
                "Room-message identifiers must be unique.",
            ));
        }
        normalized_ids.push(normalized);
    }
    let path = format!("rooms/{room_id}/messages?ids={}", normalized_ids.join(","));
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    let result = validate_message_page(result, &room_id)?;
    let messages = result
        .get("messages")
        .and_then(Value::as_array)
        .ok_or_else(ApiError::response)?;
    for message in messages {
        let id = message
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !normalized_ids
            .iter()
            .any(|requested_id| requested_id.eq_ignore_ascii_case(id))
        {
            return Err(ApiError::response());
        }
    }
    Ok(result)
}
