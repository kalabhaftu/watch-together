use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use super::playback::validate_api_revision;
use super::playback_response::validate_playback_response;
use super::queue_response::{validate_queue_item_response, validate_room_queue};
use crate::validation::validate_room_id;
use crate::{
    current_config, request_json, validate_media_title, validate_media_url, ApiError,
    DesktopApiState,
};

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
    if direction != "up" && direction != "down" {
        return Err(ApiError::validation("Queue direction must be up or down."));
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
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue/next"),
        Some(body),
    )
    .await?;
    validate_playback_response(result, &room_id)
}
