use reqwest::Method;
use serde_json::Value;
use tauri::State;

use super::youtube_playback_response::validate_youtube_eligibility;
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_check_youtube_playback_eligibility(
    room_id: String,
    video_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_youtube_video_id(&video_id)?;

    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/playback/youtube/{video_id}/eligibility"),
        None,
    )
    .await?;
    validate_youtube_eligibility(result)
}

fn validate_youtube_video_id(value: &str) -> Result<(), ApiError> {
    if value.len() != 11
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
    {
        return Err(ApiError::validation("YouTube video identifier is invalid."));
    }
    Ok(())
}
