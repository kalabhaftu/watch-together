use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

fn validate_response(value: Value, expected: Option<bool>) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    let enabled = object
        .get("memberPlaybackEnabled")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    let control = object
        .get("canControl")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    let manage = object
        .get("canManage")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    if object.len() != 3
        || control != (manage || enabled)
        || expected.is_some_and(|value| value != enabled || !manage)
    {
        return Err(ApiError::response());
    }
    Ok(value)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_room_playback_permissions(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/playback-permissions"),
        None,
    )
    .await?;
    validate_response(result, None)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_set_room_playback_permissions(
    room_id: String,
    member_playback_enabled: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::PUT,
        &format!("rooms/{room_id}/playback-permissions"),
        Some(json!({ "memberPlaybackEnabled": member_playback_enabled })),
    )
    .await?;
    validate_response(result, Some(member_playback_enabled))
}
