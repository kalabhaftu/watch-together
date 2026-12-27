use reqwest::Method;
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::State;

use crate::media_library_download::ensure_active_account;
use crate::{
    current_config, request_json, valid_utc_timestamp, validate_room_id, ApiError, DesktopApiState,
};

const MAX_TRACK_BYTES: usize = 512 * 1024;
const MAX_TRACKS: usize = 8;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SubtitleInput {
    language: String,
    label: String,
    content: String,
}

fn valid_language(value: &str) -> bool {
    let mut parts = value.split('-');
    let Some(first) = parts.next() else {
        return false;
    };
    value.len() <= 35
        && (2..=3).contains(&first.len())
        && first.bytes().all(|b| b.is_ascii_alphabetic())
        && parts.clone().count() <= 4
        && parts.all(|part| {
            (2..=8).contains(&part.len()) && part.bytes().all(|b| b.is_ascii_alphanumeric())
        })
}

fn validate_track(value: &Value) -> Result<(), ApiError> {
    let track = value
        .as_object()
        .filter(|v| v.len() == 5)
        .ok_or_else(ApiError::response)?;
    let id = track
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if validate_room_id(id).is_err()
        || !track
            .get("language")
            .and_then(Value::as_str)
            .is_some_and(valid_language)
        || !track.get("label").and_then(Value::as_str).is_some_and(|v| {
            !v.trim().is_empty()
                && v.encode_utf16().count() <= 64
                && !v.chars().any(char::is_control)
        })
        || !track
            .get("sizeBytes")
            .and_then(Value::as_u64)
            .is_some_and(|v| (1..=MAX_TRACK_BYTES as u64).contains(&v))
        || !track
            .get("createdAt")
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_list_library_subtitles(
    asset_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&asset_id)?;
    validate_room_id(&expected_account_id)?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &expected_account_id.to_ascii_lowercase()).await?;
    let response = request_json(
        &config,
        Method::GET,
        &format!("media-library/{}/subtitles", asset_id.to_ascii_lowercase()),
        None,
    )
    .await?;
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
pub(crate) async fn desktop_add_library_subtitle(
    asset_id: String,
    expected_account_id: String,
    input: SubtitleInput,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&asset_id)?;
    validate_room_id(&expected_account_id)?;
    if !valid_language(&input.language)
        || input.label.trim().is_empty()
        || input.label.encode_utf16().count() > 64
        || input.label.chars().any(char::is_control)
        || input.content.len() > MAX_TRACK_BYTES
        || !input.content.starts_with("WEBVTT")
    {
        return Err(ApiError::validation(
            "Check the subtitle language, label and WebVTT content.",
        ));
    }
    let config = current_config(&state)?;
    ensure_active_account(&config, &expected_account_id.to_ascii_lowercase()).await?;
    let response = request_json(
        &config,
        Method::POST,
        &format!("media-library/{}/subtitles", asset_id.to_ascii_lowercase()),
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
pub(crate) async fn desktop_delete_library_subtitle(
    asset_id: String,
    subtitle_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&asset_id)?;
    validate_room_id(&subtitle_id)?;
    validate_room_id(&expected_account_id)?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &expected_account_id.to_ascii_lowercase()).await?;
    let response = request_json(
        &config,
        Method::DELETE,
        &format!(
            "media-library/{}/subtitles/{}",
            asset_id.to_ascii_lowercase(),
            subtitle_id.to_ascii_lowercase()
        ),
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
