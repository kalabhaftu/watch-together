use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use super::playback_request::request_identified_playback;
use super::playback_response::{normalize_playback_source, validate_playback_response};
use crate::validation::validate_room_id;
use crate::{current_config, request_json, validate_media_title, ApiError, DesktopApiState};
#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_playback(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/playback"),
        None,
    )
    .await?;
    validate_playback_response(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_control_playback(
    room_id: String,
    request_id: String,
    command: String,
    expected_revision: u64,
    source: Option<Value>,
    title: Option<String>,
    position_ms: Option<u64>,
    playback_rate: Option<f64>,
    loop_value: Option<bool>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_api_revision(expected_revision)?;
    let command_body = match command.as_str() {
        "load"
            if source.is_some()
                && title.is_some()
                && position_ms.is_none()
                && playback_rate.is_none()
                && loop_value.is_none() =>
        {
            let source = normalize_playback_source(
                source.as_ref().ok_or_else(ApiError::response)?,
                &room_id,
            )?;
            let title = title.unwrap_or_default();
            validate_media_title(&title)?;
            json!({ "expectedRevision": expected_revision, "command": "load", "source": source, "title": title })
        }
        "play" | "pause"
            if source.is_none()
                && title.is_none()
                && position_ms.is_none()
                && playback_rate.is_none()
                && loop_value.is_none() =>
        {
            json!({ "expectedRevision": expected_revision, "command": command })
        }
        "seek"
            if source.is_none()
                && title.is_none()
                && position_ms.is_some()
                && playback_rate.is_none()
                && loop_value.is_none() =>
        {
            let position_ms = position_ms.unwrap_or_default();
            if position_ms > 604_800_000 {
                return Err(ApiError::validation(
                    "Seek position must be within seven days.",
                ));
            }
            json!({ "expectedRevision": expected_revision, "command": "seek", "positionMs": position_ms })
        }
        "rate"
            if source.is_none()
                && title.is_none()
                && position_ms.is_none()
                && playback_rate.is_some()
                && loop_value.is_none() =>
        {
            let playback_rate = playback_rate.unwrap_or_default();
            if !playback_rate.is_finite() || !(0.25..=2.0).contains(&playback_rate) {
                return Err(ApiError::validation(
                    "Playback rate must be from 0.25 to 2.",
                ));
            }
            json!({ "expectedRevision": expected_revision, "command": "rate", "playbackRate": playback_rate })
        }
        "loop"
            if source.is_none()
                && title.is_none()
                && position_ms.is_none()
                && playback_rate.is_none()
                && loop_value.is_some() =>
        {
            json!({ "expectedRevision": expected_revision, "command": "loop", "loop": loop_value.unwrap_or_default() })
        }
        _ => return Err(ApiError::validation("Playback command is invalid.")),
    };

    let result = request_identified_playback(
        &current_config(&state)?,
        &format!("rooms/{room_id}/playback/command"),
        command_body,
        &request_id,
    )
    .await?;
    validate_playback_response(result, &room_id)
}

pub(super) fn validate_api_revision(value: u64) -> Result<(), ApiError> {
    if value > 2_147_483_646 {
        return Err(ApiError::validation("Revision is invalid."));
    }
    Ok(())
}
