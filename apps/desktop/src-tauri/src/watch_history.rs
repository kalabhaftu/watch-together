use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{
    current_config, request_json, valid_utc_timestamp, validate_media_title, validate_media_url,
    ApiError, DesktopApiState,
};

const MAX_HISTORY_ITEMS: usize = 500;
const MAX_TIME_MS: u64 = 7 * 24 * 60 * 60 * 1_000;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_watch_history(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(&current_config(&state)?, Method::GET, "watch-history", None).await?;
    validate_history(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_record_watch_history(
    expected_account_id: String,
    source_url: String,
    title: Option<String>,
    position_ms: u64,
    duration_ms: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&expected_account_id)
        .map_err(|_| ApiError::validation("Account identifier is invalid."))?;
    let source_url = validate_media_url(&source_url)?;
    validate_time(position_ms)?;
    validate_time(duration_ms)?;

    let mut body = json!({
        "expectedAccountId": expected_account_id.to_lowercase(),
        "sourceUrl": source_url,
        "positionMs": position_ms,
        "durationMs": duration_ms,
    });
    if let Some(title) = title.filter(|value| !value.trim().is_empty()) {
        validate_media_title(&title)?;
        body["title"] = Value::String(title);
    }

    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        "watch-history",
        Some(body),
    )
    .await?;
    validate_history_item_response(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_remove_watch_history_item(
    item_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&item_id)
        .map_err(|_| ApiError::validation("Watch history item identifier is invalid."))?;
    let result = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("watch-history/{item_id}"),
        None,
    )
    .await?;
    let response = result.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 || response.get("removed").and_then(Value::as_bool) != Some(true) {
        return Err(ApiError::response());
    }
    Ok(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_clear_watch_history(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::DELETE,
        "watch-history",
        None,
    )
    .await?;
    let response = result.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 || response.get("cleared").and_then(Value::as_bool) != Some(true) {
        return Err(ApiError::response());
    }
    Ok(result)
}

fn validate_time(value: u64) -> Result<(), ApiError> {
    if value > MAX_TIME_MS {
        return Err(ApiError::validation(
            "Watch history time must be an integer between 0 and 7 days.",
        ));
    }
    Ok(())
}

fn validate_history(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    let items = response
        .get("items")
        .and_then(Value::as_array)
        .filter(|items| items.len() <= MAX_HISTORY_ITEMS)
        .ok_or_else(ApiError::response)?;
    for item in items {
        validate_history_item(item)?;
    }
    Ok(value)
}

fn validate_history_item_response(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    validate_history_item(response.get("item").ok_or_else(ApiError::response)?)?;
    Ok(value)
}

fn validate_history_item(value: &Value) -> Result<(), ApiError> {
    let item = value.as_object().ok_or_else(ApiError::response)?;
    if item.len() != 6 {
        return Err(ApiError::response());
    }
    validate_room_id(
        item.get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;

    let source_url = item
        .get("sourceUrl")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if validate_media_url(source_url).map_err(|_| ApiError::response())? != source_url {
        return Err(ApiError::response());
    }
    validate_media_title(
        item.get("title")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;

    for field in ["positionMs", "durationMs"] {
        let value = item
            .get(field)
            .and_then(Value::as_u64)
            .ok_or_else(ApiError::response)?;
        if value > MAX_TIME_MS {
            return Err(ApiError::response());
        }
    }
    if !item
        .get("lastWatchedAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}
