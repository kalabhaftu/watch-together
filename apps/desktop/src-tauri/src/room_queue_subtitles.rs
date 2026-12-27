use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::media_library_download::ensure_current_account;
use crate::subtitle_contract::{
    validate_input, validate_track, SubtitleInput, MAX_TRACKS, MAX_TRACK_BYTES,
};
use crate::{
    current_config, request_bounded_bytes, request_json, validate_room_id, ApiError,
    DesktopApiState,
};

fn validate_target(room_id: &str, item_id: &str, account_id: &str) -> Result<String, ApiError> {
    validate_room_id(room_id)?;
    validate_room_id(item_id)?;
    validate_room_id(account_id)?;
    Ok(format!(
        "room-queue-subtitles/{}/{}",
        room_id.to_ascii_lowercase(),
        item_id.to_ascii_lowercase()
    ))
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_list_queue_subtitles(
    room_id: String,
    item_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let path = validate_target(&room_id, &item_id, &expected_account_id)?;
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &expected_account_id.to_ascii_lowercase()).await?;
    let response = request_json(&config, Method::GET, &path, None).await?;
    let items = response
        .as_object()
        .filter(|v| v.len() == 1)
        .and_then(|v| v.get("items"))
        .and_then(Value::as_array)
        .filter(|v| v.len() <= MAX_TRACKS)
        .ok_or_else(ApiError::response)?;
    for item in items {
        validate_track(item)?;
    }
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_add_queue_subtitle(
    room_id: String,
    item_id: String,
    expected_account_id: String,
    input: SubtitleInput,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let path = validate_target(&room_id, &item_id, &expected_account_id)?;
    validate_input(&input)?;
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &expected_account_id.to_ascii_lowercase()).await?;
    let response = request_json(
        &config,
        Method::POST,
        &path,
        Some(json!({ "language": input.language, "label": input.label, "content": input.content })),
    )
    .await?;
    let item = response
        .as_object()
        .filter(|v| v.len() == 1)
        .and_then(|v| v.get("item"))
        .ok_or_else(ApiError::response)?;
    validate_track(item)?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_delete_queue_subtitle(
    room_id: String,
    item_id: String,
    subtitle_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let path = validate_target(&room_id, &item_id, &expected_account_id)?;
    validate_room_id(&subtitle_id)?;
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &expected_account_id.to_ascii_lowercase()).await?;
    let response = request_json(
        &config,
        Method::DELETE,
        &format!("{path}/{}", subtitle_id.to_ascii_lowercase()),
        None,
    )
    .await?;
    if !response
        .as_object()
        .is_some_and(|v| v.len() == 1 && v.get("deleted").and_then(Value::as_bool) == Some(true))
    {
        return Err(ApiError::response());
    }
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_queue_subtitle_content(
    room_id: String,
    item_id: String,
    subtitle_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<String, ApiError> {
    let path = validate_target(&room_id, &item_id, &expected_account_id)?;
    validate_room_id(&subtitle_id)?;
    let _guard = state
        .private_playback
        .acquire()
        .ok_or_else(|| ApiError::validation("Too many subtitle requests. Try again."))?;
    let config = current_config(&state)?;
    let account_id = expected_account_id.to_ascii_lowercase();
    ensure_current_account(&state, &config, &account_id).await?;
    let bytes = request_bounded_bytes(
        &config,
        Method::GET,
        &format!("{path}/{}", subtitle_id.to_ascii_lowercase()),
        None,
        "text/vtt",
        None,
        "text/vtt",
        MAX_TRACK_BYTES,
    )
    .await?;
    ensure_current_account(&state, &config, &account_id).await?;
    String::from_utf8(bytes).map_err(|_| ApiError::response())
}
