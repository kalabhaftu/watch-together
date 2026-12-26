use std::collections::HashSet;

use reqwest::{Method, Url};
use serde_json::{json, Value};
use tauri::State;

use crate::queue_response::validate_queue_item_response;
use crate::validation::{
    valid_utc_timestamp, validate_media_title, validate_media_url, validate_room_id,
};
use crate::{current_config, request_json, ApiError, DesktopApiState};

// Decode the path before checking for private room-media links.
fn is_private_media_path(url: &Url) -> bool {
    let bytes = url.path().as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[index + 1..index + 3])
                .ok()
                .and_then(|value| u8::from_str_radix(value, 16).ok());
            if let Some(byte) = hex {
                decoded.push(byte.to_ascii_lowercase());
                index += 3;
                continue;
            }
        }
        decoded.push(bytes[index].to_ascii_lowercase());
        index += 1;
    }
    decoded.starts_with(b"/api/room-media/")
}

fn validate_source(value: &str) -> Result<String, ApiError> {
    let normalized = validate_media_url(value)?;
    let url = Url::parse(&normalized).map_err(|_| ApiError::validation("Invalid video link."))?;
    if is_private_media_path(&url) {
        return Err(ApiError::validation(
            "Private room media cannot be suggested.",
        ));
    }
    Ok(normalized)
}

fn validate_suggestion(
    value: &Value,
    room_id: &str,
    expected_id: Option<&str>,
) -> Result<(), ApiError> {
    let item = value.as_object().ok_or_else(ApiError::response)?;
    if item.len() != 6 {
        return Err(ApiError::response());
    }
    for field in ["id", "roomId", "addedByUserId"] {
        validate_room_id(
            item.get(field)
                .and_then(Value::as_str)
                .ok_or_else(ApiError::response)?,
        )
        .map_err(|_| ApiError::response())?;
    }
    if !item["roomId"]
        .as_str()
        .is_some_and(|id| id.eq_ignore_ascii_case(room_id))
        || expected_id.is_some_and(|expected| {
            !item["id"]
                .as_str()
                .is_some_and(|id| id.eq_ignore_ascii_case(expected))
        })
    {
        return Err(ApiError::response());
    }
    validate_source(
        item.get("sourceUrl")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;
    validate_media_title(
        item.get("title")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;
    if !item
        .get("createdAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_suggestion_response(
    value: Value,
    room_id: &str,
    expected_id: Option<&str>,
) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    validate_suggestion(
        response.get("suggestion").ok_or_else(ApiError::response)?,
        room_id,
        expected_id,
    )?;
    Ok(value)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_list_room_queue_suggestions(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let value = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/queue-suggestions"),
        None,
    )
    .await?;
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let suggestions = object
        .get("suggestions")
        .and_then(Value::as_array)
        .filter(|items| items.len() <= 100)
        .ok_or_else(ApiError::response)?;
    let mut seen = HashSet::new();
    for suggestion in suggestions {
        validate_suggestion(suggestion, &room_id, None)?;
        let id = suggestion["id"]
            .as_str()
            .ok_or_else(ApiError::response)?
            .to_ascii_lowercase();
        if !seen.insert(id) {
            return Err(ApiError::response());
        }
    }
    Ok(value)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_create_room_queue_suggestion(
    room_id: String,
    source_url: String,
    title: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let source_url = validate_source(&source_url)?;
    let mut body = json!({ "sourceUrl": source_url });
    if let Some(title) = title {
        validate_media_title(&title)?;
        body["title"] = json!(title);
    }
    let value = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue-suggestions"),
        Some(body),
    )
    .await?;
    validate_suggestion_response(value, &room_id, None)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_remove_room_queue_suggestion(
    room_id: String,
    suggestion_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&suggestion_id)?;
    let value = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("rooms/{room_id}/queue-suggestions/{suggestion_id}"),
        None,
    )
    .await?;
    validate_suggestion_response(value, &room_id, Some(&suggestion_id))
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_approve_room_queue_suggestion(
    room_id: String,
    suggestion_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&suggestion_id)?;
    let value = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue-suggestions/{suggestion_id}/approve"),
        None,
    )
    .await?;
    validate_queue_item_response(value, &room_id)
}
