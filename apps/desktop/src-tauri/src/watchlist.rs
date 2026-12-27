use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{
    current_config, request_json, valid_utc_timestamp, validate_media_title, validate_media_url,
    ApiError, DesktopApiState,
};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_watchlist(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/watchlist"),
        None,
    )
    .await?;
    validate_watchlist(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_add_watchlist_item(
    room_id: String,
    source_url: String,
    title: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let source_url = validate_media_url(&source_url)?;
    let mut body = json!({ "sourceUrl": source_url });
    if let Some(title) = title.filter(|value| !value.trim().is_empty()) {
        validate_media_title(&title)?;
        body["title"] = Value::String(title);
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/watchlist"),
        Some(body),
    )
    .await?;
    validate_watchlist_item_response(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_remove_watchlist_item(
    room_id: String,
    item_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&item_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("rooms/{room_id}/watchlist/{item_id}"),
        None,
    )
    .await?;
    let response = result.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 || response.get("removed").and_then(Value::as_bool) != Some(true) {
        return Err(ApiError::response());
    }
    Ok(result)
}

fn validate_watchlist(value: Value, expected_room_id: &str) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    let items = response
        .get("items")
        .and_then(Value::as_array)
        .filter(|items| items.len() <= 100)
        .ok_or_else(ApiError::response)?;
    for item in items {
        validate_watchlist_item(item, expected_room_id)?;
    }
    Ok(value)
}

fn validate_watchlist_item_response(
    value: Value,
    expected_room_id: &str,
) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    validate_watchlist_item(
        response.get("item").ok_or_else(ApiError::response)?,
        expected_room_id,
    )?;
    Ok(value)
}

pub(crate) fn validate_watchlist_item(value: &Value, expected_room_id: &str) -> Result<(), ApiError> {
    let item = value.as_object().ok_or_else(ApiError::response)?;
    if item.len() != 6 {
        return Err(ApiError::response());
    }
    for field in ["id", "addedByUserId"] {
        validate_room_id(
            item.get(field)
                .and_then(Value::as_str)
                .ok_or_else(ApiError::response)?,
        )
        .map_err(|_| ApiError::response())?;
    }
    let room_id = item
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(room_id).map_err(|_| ApiError::response())?;
    if !room_id.eq_ignore_ascii_case(expected_room_id) {
        return Err(ApiError::response());
    }
    validate_media_url(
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
        .get("addedAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}
