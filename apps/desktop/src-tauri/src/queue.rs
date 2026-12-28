use reqwest::Method;
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::State;

use super::playback::validate_api_revision;
use super::playback_request::request_identified_playback;
use super::playback_response::validate_playback_response;
use super::queue_response::{validate_queue_item_response, validate_room_queue};
use crate::validation::validate_room_id;
use crate::{
    current_config, request_json, validate_media_title, validate_media_url, ApiError,
    DesktopApiState,
};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct QueueImportRequest {
    expected_revision: u64,
    items: Vec<QueueImportItem>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct QueueImportItem {
    source_url: String,
    title: Option<String>,
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_import_queue_items(
    room_id: String,
    request: QueueImportRequest,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_api_revision(request.expected_revision)?;
    if request.items.is_empty() || request.items.len() > 20 {
        return Err(ApiError::validation("Import between 1 and 20 queue items."));
    }
    let mut items = Vec::with_capacity(request.items.len());
    for item in request.items {
        let source_url = validate_media_url(&item.source_url)?;
        let mut value = json!({ "sourceUrl": source_url });
        if let Some(title) = item.title {
            validate_media_title(&title)?;
            value["title"] = Value::String(title);
        }
        items.push(value);
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue/import"),
        Some(json!({ "expectedRevision": request.expected_revision, "items": items })),
    )
    .await?;
    validate_room_queue(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_queue(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/queue"),
        None,
    )
    .await?;
    validate_room_queue(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_add_queue_item(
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
        &format!("rooms/{room_id}/queue"),
        Some(body),
    )
    .await?;
    validate_queue_item_response(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_remove_queue_item(
    room_id: String,
    item_id: String,
    expected_revision: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&item_id)?;
    validate_api_revision(expected_revision)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue/{item_id}/remove"),
        Some(json!({ "expectedRevision": expected_revision })),
    )
    .await?;
    validate_room_queue(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_move_queue_item(
    room_id: String,
    item_id: String,
    expected_revision: u64,
    direction: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&item_id)?;
    validate_api_revision(expected_revision)?;
    if !matches!(direction.as_str(), "up" | "down" | "first" | "last") {
        return Err(ApiError::validation("Queue direction must be up, down, first or last."));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue/{item_id}/move"),
        Some(json!({ "expectedRevision": expected_revision, "direction": direction })),
    )
    .await?;
    validate_room_queue(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_next_queue_item(
    room_id: String,
    request_id: String,
    expected_revision: u64,
    item_id: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_api_revision(expected_revision)?;
    let mut body = json!({ "expectedRevision": expected_revision });
    if let Some(item_id) = item_id {
        validate_room_id(&item_id)?;
        body["itemId"] = Value::String(item_id);
    }
    let result = request_identified_playback(
        &current_config(&state)?,
        &format!("rooms/{room_id}/queue/next"),
        body,
        &request_id,
    )
    .await?;
    validate_playback_response(result, &room_id)
}
