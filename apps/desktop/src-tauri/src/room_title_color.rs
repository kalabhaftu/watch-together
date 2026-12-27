use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

fn normalize_color(value: &str) -> Option<String> {
    let bytes = value.as_bytes();
    (bytes.len() == 7 && bytes[0] == b'#' && bytes[1..].iter().all(u8::is_ascii_hexdigit))
        .then(|| value.to_ascii_uppercase())
}

fn validate_response(
    value: Value,
    room_id: &str,
    expected: Option<&Option<String>>,
) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    let id = object
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let can_manage = object
        .get("canManage")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    let color = match object.get("color") {
        Some(Value::Null) => None,
        Some(Value::String(color)) => Some(normalize_color(color).ok_or_else(ApiError::response)?),
        _ => return Err(ApiError::response()),
    };
    if object.len() != 3
        || !id.eq_ignore_ascii_case(room_id)
        || expected.is_some_and(|expected| !can_manage || *expected != color)
    {
        return Err(ApiError::response());
    }
    Ok(json!({ "roomId": id, "color": color, "canManage": can_manage }))
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_room_title_color(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/title-color"),
        None,
    )
    .await?;
    validate_response(result, &room_id, None)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_room_title_color(
    room_id: String,
    color: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let color = match color {
        Some(color) => Some(normalize_color(&color).ok_or_else(|| {
            ApiError::validation("Room title color must be a six-digit hex color.")
        })?),
        None => None,
    };
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("rooms/{room_id}/title-color"),
        Some(json!({ "color": color })),
    )
    .await?;
    validate_response(result, &room_id, Some(&color))
}
