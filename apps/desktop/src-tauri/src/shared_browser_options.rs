use std::collections::HashSet;

use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

const SCREEN_PRESETS: [&str; 3] = ["960x540@15", "1280x720@30", "1920x1080@30"];
const MIN_DURATION_SECONDS: u64 = 60;
const MAX_DURATION_SECONDS: u64 = 86_400;

pub(super) fn valid_screen(value: &str) -> bool {
    SCREEN_PRESETS.contains(&value)
}

pub(super) fn valid_duration(value: u64) -> bool {
    (MIN_DURATION_SECONDS..=MAX_DURATION_SECONDS).contains(&value)
}

pub(super) fn valid_profile_id(value: &str) -> bool {
    let bytes = value.as_bytes();
    (1..=32).contains(&bytes.len())
        && bytes[0].is_ascii_lowercase()
        && bytes
            .iter()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || *byte == b'-')
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_shared_browser_options(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let value = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/shared-browser/options"),
        None,
    )
    .await?;
    let object = value
        .as_object()
        .filter(|object| object.len() == 3)
        .ok_or_else(ApiError::response)?;
    let default = object
        .get("defaultDurationSeconds")
        .and_then(Value::as_u64)
        .ok_or_else(ApiError::response)?;
    let maximum = object
        .get("maximumDurationSeconds")
        .and_then(Value::as_u64)
        .ok_or_else(ApiError::response)?;
    let minimum = object
        .get("minimumDurationSeconds")
        .ok_or_else(ApiError::response)?;
    if default < 1
        || maximum < default
        || maximum > MAX_DURATION_SECONDS
        || (maximum < MIN_DURATION_SECONDS && !minimum.is_null())
        || (maximum >= MIN_DURATION_SECONDS && minimum.as_u64() != Some(MIN_DURATION_SECONDS))
    {
        return Err(ApiError::response());
    }
    Ok(value)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_shared_browser_cloud_profiles(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let value = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/shared-browser/cloud-profiles"),
        None,
    )
    .await?;
    let object = value
        .as_object()
        .filter(|object| object.len() == 1)
        .ok_or_else(ApiError::response)?;
    let profiles = object
        .get("profiles")
        .and_then(Value::as_array)
        .filter(|profiles| profiles.len() <= 8)
        .ok_or_else(ApiError::response)?;
    let mut ids = HashSet::new();
    for profile in profiles {
        let profile = profile
            .as_object()
            .filter(|profile| profile.len() == 2)
            .ok_or_else(ApiError::response)?;
        let id = profile
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        let label = profile
            .get("label")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !valid_profile_id(id)
            || !ids.insert(id)
            || label.is_empty()
            || label.trim() != label
            || label.encode_utf16().count() > 64
            || label.chars().any(|c| c <= '\u{1f}' || c == '\u{7f}')
        {
            return Err(ApiError::response());
        }
    }
    Ok(value)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_shared_browser_screen_presets(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let value = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/shared-browser/screen-presets"),
        None,
    )
    .await?;
    let object = value
        .as_object()
        .filter(|object| object.len() == 1)
        .ok_or_else(ApiError::response)?;
    let presets = object
        .get("screenPresets")
        .and_then(Value::as_array)
        .filter(|presets| !presets.is_empty() && presets.len() <= SCREEN_PRESETS.len())
        .ok_or_else(ApiError::response)?;
    let mut next = 0;
    for preset in presets {
        let value = preset.as_str().ok_or_else(ApiError::response)?;
        let offset = SCREEN_PRESETS[next..]
            .iter()
            .position(|candidate| *candidate == value)
            .ok_or_else(ApiError::response)?;
        next += offset + 1;
    }
    Ok(value)
}
