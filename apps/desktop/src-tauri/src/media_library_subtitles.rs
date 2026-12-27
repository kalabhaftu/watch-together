use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::media_library_download::ensure_current_account;
use crate::subtitle_contract::{validate_input, validate_track, SubtitleInput, MAX_TRACKS};
use crate::{current_config, request_json, validate_room_id, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_list_library_subtitles(
    asset_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&asset_id)?;
    validate_room_id(&expected_account_id)?;
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &expected_account_id.to_ascii_lowercase()).await?;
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
    validate_input(&input)?;
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &expected_account_id.to_ascii_lowercase()).await?;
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
    ensure_current_account(&state, &config, &expected_account_id.to_ascii_lowercase()).await?;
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
