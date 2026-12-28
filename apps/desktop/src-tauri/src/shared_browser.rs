use std::time::Duration;

use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::shared_browser_options::{valid_duration, valid_profile_id, valid_screen};
use crate::shared_browser_response::validate_browser_session_response;
use crate::validation::validate_room_id;
use crate::{current_config, request_json, request_json_with_limits, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_shared_browser(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/shared-browser/session"),
        None,
    )
    .await?;
    validate_browser_session_response(result, &room_id, None)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_start_shared_browser(
    room_id: String,
    request_id: String,
    screen: Option<String>,
    duration_seconds: Option<u64>,
    cloud_profile_id: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&request_id)?;
    let bytes = request_id.as_bytes();
    if bytes[14] != b'4'
        || !matches!(bytes[19].to_ascii_lowercase(), b'8' | b'9' | b'a' | b'b')
        || screen.as_deref().is_some_and(|value| !valid_screen(value))
        || duration_seconds.is_some_and(|value| !valid_duration(value))
        || cloud_profile_id
            .as_deref()
            .is_some_and(|value| !valid_profile_id(value))
    {
        return Err(ApiError::validation(
            "Choose a valid shared browser request and display quality.",
        ));
    }
    let mut body = json!({ "requestId": request_id });
    if let Some(screen) = screen {
        body["screen"] = Value::String(screen);
    }
    if let Some(duration) = duration_seconds {
        body["durationSeconds"] = json!(duration);
    }
    if let Some(profile) = cloud_profile_id {
        body["cloudProfileId"] = Value::String(profile);
    }
    let result = request_json_with_limits(
        &current_config(&state)?,
        Method::PUT,
        &format!("rooms/{room_id}/shared-browser/session"),
        Some(body),
        1_048_576,
        Duration::from_secs(45),
    )
    .await?;
    validate_browser_session_response(result, &room_id, None)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_set_shared_browser_controller(
    room_id: String,
    session_id: String,
    target_user_id: Option<String>,
    expected_revision: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&session_id)?;
    if let Some(target) = &target_user_id {
        validate_room_id(target)?;
    }
    if !(1..=9_007_199_254_740_991).contains(&expected_revision) {
        return Err(ApiError::validation("Shared browser revision is invalid."));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PUT,
        &format!("rooms/{room_id}/shared-browser/session/{session_id}/controller"),
        Some(json!({ "targetUserId": target_user_id, "expectedRevision": expected_revision })),
    )
    .await?;
    validate_browser_session_response(result, &room_id, Some(&session_id))
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_stop_shared_browser(
    room_id: String,
    session_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&session_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("rooms/{room_id}/shared-browser/session/{session_id}"),
        None,
    )
    .await?;
    validate_browser_session_response(result, &room_id, Some(&session_id))
}
