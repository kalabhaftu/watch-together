use std::collections::HashSet;

use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::watchlist::validate_watchlist_item;
use crate::{current_config, request_json, ApiError, DesktopApiState};

const MAX_PICKS: usize = 30;
const MAX_REVISION: u64 = i32::MAX as u64;

fn validate_picks(value: Value, room_id: &str) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 3
        || !response.get("canManage").is_some_and(Value::is_boolean)
        || !response
            .get("revision")
            .and_then(Value::as_u64)
            .is_some_and(|revision| revision <= MAX_REVISION)
    {
        return Err(ApiError::response());
    }
    let items = response
        .get("items")
        .and_then(Value::as_array)
        .filter(|items| items.len() <= MAX_PICKS)
        .ok_or_else(ApiError::response)?;
    let mut ids = HashSet::new();
    for item in items {
        validate_watchlist_item(item, room_id)?;
        let id = item
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !ids.insert(id.to_ascii_lowercase()) {
            return Err(ApiError::response());
        }
    }
    Ok(value)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_room_media_picks(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/media-picks"),
        None,
    )
    .await?;
    validate_picks(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_set_room_media_picks(
    room_id: String,
    item_ids: Vec<String>,
    expected_revision: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if item_ids.len() > MAX_PICKS || expected_revision >= MAX_REVISION {
        return Err(ApiError::validation(
            "Choose up to 30 items and a valid revision.",
        ));
    }
    let mut ids = HashSet::new();
    for id in &item_ids {
        validate_room_id(id)?;
        if !ids.insert(id.to_ascii_lowercase()) {
            return Err(ApiError::validation("Media picks must be unique."));
        }
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PUT,
        &format!("rooms/{room_id}/media-picks"),
        Some(json!({ "itemIds": item_ids, "expectedRevision": expected_revision })),
    )
    .await?;
    let result = validate_picks(result, &room_id)?;
    let items = result["items"].as_array().ok_or_else(ApiError::response)?;
    if result["canManage"] != true
        || result["revision"].as_u64() != Some(expected_revision + 1)
        || items.len() != item_ids.len()
        || items.iter().zip(&item_ids).any(|(item, id)| {
            !item["id"]
                .as_str()
                .is_some_and(|actual| actual.eq_ignore_ascii_case(id))
        })
    {
        return Err(ApiError::response());
    }
    Ok(result)
}
