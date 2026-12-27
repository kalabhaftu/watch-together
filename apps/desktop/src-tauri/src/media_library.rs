use std::time::Duration;

use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::media_library_download::ensure_current_account;
use crate::media_library_response::{
    validate_media_library_response, validate_media_uploads_response,
};
use crate::validation::validate_room_id;
use crate::{
    api_transport::MAX_RESPONSE_BYTES, current_config, request_json, request_json_with_limits,
    ApiError, DesktopApiState,
};

const MEDIA_UPLOAD_CANCEL_TIMEOUT: Duration = Duration::from_secs(150);

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_media_library(
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&expected_account_id)?;
    let account_id = expected_account_id.to_ascii_lowercase();
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &account_id).await?;
    let response = request_json(&config, Method::GET, "media-library", None).await?;
    ensure_current_account(&state, &config, &account_id).await?;
    validate_media_library_response(&response)?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_delete_media_asset(
    asset_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&asset_id)
        .map_err(|_| ApiError::validation("Media identifier is invalid."))?;
    validate_room_id(&expected_account_id)?;
    let account_id = expected_account_id.to_ascii_lowercase();
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &account_id).await?;
    let response = request_json(
        &config,
        Method::DELETE,
        &format!("media-library/{}", asset_id.to_ascii_lowercase()),
        None,
    )
    .await?;
    ensure_current_account(&state, &config, &account_id).await?;
    let response = response.as_object().filter(|object| {
        object.len() == 1 && object.get("deleted").and_then(Value::as_bool) == Some(true)
    });
    if response.is_none() {
        return Err(ApiError::response());
    }
    Ok(json!({ "deleted": true }))
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_media_uploads(
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&expected_account_id)?;
    let account_id = expected_account_id.to_ascii_lowercase();
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &account_id).await?;
    let response = request_json(&config, Method::GET, "media-library/uploads", None).await?;
    ensure_current_account(&state, &config, &account_id).await?;
    validate_media_uploads_response(&response)?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_cancel_media_upload(
    upload_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&upload_id)
        .map_err(|_| ApiError::validation("Upload identifier is invalid."))?;
    validate_room_id(&expected_account_id)?;
    let account_id = expected_account_id.to_ascii_lowercase();
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &account_id).await?;
    let response = request_json_with_limits(
        &config,
        Method::DELETE,
        &format!("media-library/uploads/{}", upload_id.to_ascii_lowercase()),
        None,
        MAX_RESPONSE_BYTES,
        MEDIA_UPLOAD_CANCEL_TIMEOUT,
    )
    .await?;
    ensure_current_account(&state, &config, &account_id).await?;
    let response = response.as_object().filter(|object| {
        object.len() == 1 && object.get("cancelled").and_then(Value::as_bool) == Some(true)
    });
    if response.is_none() {
        return Err(ApiError::response());
    }
    Ok(json!({ "cancelled": true }))
}
