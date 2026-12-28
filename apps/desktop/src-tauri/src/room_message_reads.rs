use std::collections::HashSet;

use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::media_library_download::ensure_current_account;
use crate::room_capacity::MAX_ROOM_MEMBERS;
use crate::{current_config, request_json, validate_room_id, ApiError, DesktopApiState};

fn validate_id(value: &str) -> Result<(), ApiError> {
    validate_room_id(value)?;
    let bytes = value.as_bytes();
    if !matches!(bytes[14], b'1'..=b'8')
        || !matches!(bytes[19], b'8' | b'9' | b'a' | b'b' | b'A' | b'B')
    {
        return Err(ApiError::validation("Identifier is invalid."));
    }
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_mark_room_message_read(
    room_id: String,
    message_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_id(&room_id)?;
    validate_id(&message_id)?;
    validate_id(&expected_account_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/message-reads"),
        Some(json!({ "messageId": message_id, "expectedAccountId": expected_account_id })),
    )
    .await?;
    if !result.as_object().is_some_and(|object| {
        object.len() == 1
            && object
                .get("sequence")
                .and_then(Value::as_u64)
                .is_some_and(|n| n <= 9_007_199_254_740_991)
    }) {
        return Err(ApiError::response());
    }
    Ok(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_room_message_receipts(
    room_id: String,
    message_ids: Vec<String>,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_id(&room_id)?;
    validate_id(&expected_account_id)?;
    if message_ids.is_empty() || message_ids.len() > 50 {
        return Err(ApiError::validation(
            "Send 1 to 50 unique message identifiers.",
        ));
    }
    let mut requested = HashSet::new();
    for id in &message_ids {
        validate_id(id)?;
        if !requested.insert(id.to_ascii_lowercase()) {
            return Err(ApiError::validation("Message identifiers must be unique."));
        }
    }
    let config = current_config(&state)?;
    let account_id = expected_account_id.to_ascii_lowercase();
    ensure_current_account(&state, &config, &account_id).await?;
    let result = request_json(
        &config,
        Method::GET,
        &format!(
            "rooms/{room_id}/message-reads?ids={}",
            message_ids.join(",")
        ),
        None,
    )
    .await?;
    ensure_current_account(&state, &config, &account_id).await?;
    let object = result
        .as_object()
        .filter(|object| object.len() == 1)
        .ok_or_else(ApiError::response)?;
    let receipts = object
        .get("receipts")
        .and_then(Value::as_array)
        .filter(|receipts| receipts.len() <= requested.len())
        .ok_or_else(ApiError::response)?;
    let mut seen = HashSet::new();
    for receipt in receipts {
        let receipt = receipt
            .as_object()
            .filter(|object| object.len() == 2)
            .ok_or_else(ApiError::response)?;
        let id = receipt
            .get("messageId")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?
            .to_ascii_lowercase();
        if !requested.contains(&id)
            || !seen.insert(id)
            || !receipt
                .get("readCount")
                .and_then(Value::as_u64)
                .is_some_and(|count| count < MAX_ROOM_MEMBERS)
        {
            return Err(ApiError::response());
        }
    }
    Ok(result)
}
