use reqwest::Method;
use serde_json::{json, Value};
use tauri::{
    ipc::{InvokeBody, Request},
    State,
};

use super::relay::file_type;
use crate::media_library_download::ensure_active_account;
use crate::{
    current_config, request_bounded_bytes, request_json, validate_room_id, ApiError,
    DesktopApiState,
};

fn validate_ids(room_id: &str, relay_id: &str, account_id: &str) -> Result<(), ApiError> {
    for id in [room_id, relay_id, account_id] {
        validate_room_id(id)?;
    }
    Ok(())
}

fn route(room_id: &str, relay_id: &str) -> String {
    format!(
        "rooms/{}/hls-relay/{}",
        room_id.to_ascii_lowercase(),
        relay_id.to_ascii_lowercase()
    )
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_create_room_hls_relay(
    room_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&expected_account_id)?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &expected_account_id.to_ascii_lowercase()).await?;
    let response = request_json(
        &config,
        Method::POST,
        &format!("rooms/{}/hls-relay", room_id.to_ascii_lowercase()),
        None,
    )
    .await?;
    let id = response
        .get("sessionId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id)?;
    Ok(json!({"sessionId": id}))
}

// Metadata is passed as IPC headers and the segment as a bounded raw payload.
#[tauri::command]
pub(crate) async fn desktop_upload_room_hls_relay(
    request: Request<'_>,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    let header = |name: &str| {
        request
            .headers()
            .get(name)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| ApiError::validation("Invalid relay upload metadata."))
    };
    let room = header("x-watch-room")?;
    let relay = header("x-watch-relay")?;
    let account = header("x-watch-account")?;
    let file = header("x-watch-file")?;
    validate_ids(room, relay, account)?;
    let (_, limit) = file_type(file).ok_or_else(|| ApiError::validation("Invalid relay file."))?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err(ApiError::response());
    };
    if bytes.is_empty() || bytes.len() > limit {
        return Err(ApiError::response());
    }
    let config = current_config(&state)?;
    ensure_active_account(&config, &account.to_ascii_lowercase()).await?;
    let response = request_bounded_bytes(
        &config,
        Method::PUT,
        &format!("{}/{file}", route(room, relay)),
        Some("application/octet-stream"),
        "application/json",
        Some(bytes.clone()),
        "application/json",
        1024,
    )
    .await?;
    let value: Value = serde_json::from_slice(&response).map_err(|_| ApiError::response())?;
    if value.get("stored").and_then(Value::as_bool) != Some(true) {
        return Err(ApiError::response());
    }
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_read_room_hls_relay(
    room_id: String,
    relay_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<bool, ApiError> {
    validate_ids(&room_id, &relay_id, &expected_account_id)?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &expected_account_id.to_ascii_lowercase()).await?;
    match request_bounded_bytes(
        &config,
        Method::GET,
        &format!("{}/master.m3u8", route(&room_id, &relay_id)),
        None,
        "application/vnd.apple.mpegurl",
        None,
        "application/vnd.apple.mpegurl",
        64 * 1024,
    )
    .await
    {
        Ok(_) => Ok(true),
        Err(error) if error.status == Some(404) => Ok(false),
        Err(error) => Err(error),
    }
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_stop_room_hls_relay(
    room_id: String,
    relay_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    validate_ids(&room_id, &relay_id, &expected_account_id)?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &expected_account_id.to_ascii_lowercase()).await?;
    let result = request_json(&config, Method::DELETE, &route(&room_id, &relay_id), None).await?;
    if result.get("stopped").and_then(Value::as_bool) != Some(true) {
        return Err(ApiError::response());
    }
    Ok(())
}
