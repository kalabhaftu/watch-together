#[cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))]
use std::{path::PathBuf, process::Command};

use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{
    current_config, request_json, valid_utc_timestamp, validate_media_title, validate_media_url,
    ApiError, DesktopApiState,
};

const MAX_PERSONAL_WATCHLIST_ITEMS: usize = 250;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_personal_watchlist(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(&current_config(&state)?, Method::GET, "watchlist", None).await?;
    validate_personal_watchlist(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_add_personal_watchlist_item(
    source_url: String,
    title: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let source_url = validate_media_url(&source_url)?;
    let mut body = json!({ "sourceUrl": source_url });
    if let Some(title) = title.filter(|value| !value.trim().is_empty()) {
        validate_media_title(&title)?;
        body["title"] = Value::String(title);
    }

    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        "watchlist",
        Some(body),
    )
    .await?;
    validate_personal_watchlist_item_response(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_remove_personal_watchlist_item(
    item_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&item_id)
        .map_err(|_| ApiError::validation("Watchlist item identifier is invalid."))?;
    let result = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("watchlist/{item_id}"),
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
pub(super) fn desktop_open_personal_watchlist_url(source_url: String) -> Result<(), ApiError> {
    let source_url = validate_media_url(&source_url)?;

    #[cfg(target_os = "windows")]
    let opener = std::env::var_os("SystemRoot")
        .map(PathBuf::from)
        .map(|root| root.join("explorer.exe"))
        .ok_or_else(ApiError::external_open)?;
    #[cfg(target_os = "macos")]
    let opener = PathBuf::from("/usr/bin/open");
    #[cfg(target_os = "linux")]
    let opener = PathBuf::from("/usr/bin/xdg-open");
    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    return Err(ApiError::external_open());

    #[cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))]
    Command::new(opener)
        .arg(source_url)
        .spawn()
        .map(|_| ())
        .map_err(|_| ApiError::external_open())
}

fn validate_personal_watchlist(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    let items = response
        .get("items")
        .and_then(Value::as_array)
        .filter(|items| items.len() <= MAX_PERSONAL_WATCHLIST_ITEMS)
        .ok_or_else(ApiError::response)?;
    for item in items {
        validate_personal_watchlist_item(item)?;
    }
    Ok(value)
}

fn validate_personal_watchlist_item_response(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    validate_personal_watchlist_item(response.get("item").ok_or_else(ApiError::response)?)?;
    Ok(value)
}

fn validate_personal_watchlist_item(value: &Value) -> Result<(), ApiError> {
    let item = value.as_object().ok_or_else(ApiError::response)?;
    if item.len() != 4 {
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
    let normalized_url = validate_media_url(source_url).map_err(|_| ApiError::response())?;
    if normalized_url != source_url {
        return Err(ApiError::response());
    }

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
