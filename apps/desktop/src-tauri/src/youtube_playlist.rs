use reqwest::Method;
use serde_json::Value;
use tauri::State;

use super::youtube_playlist_response::validate_youtube_playlist_page;
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_browse_youtube_playlist(
    room_id: String,
    playlist_id: String,
    page_token: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if !is_playlist_id(&playlist_id)
        || page_token
            .as_deref()
            .is_some_and(|token| !is_page_token(token))
    {
        return Err(ApiError::validation(
            "YouTube playlist or page token is invalid.",
        ));
    }
    let mut path = format!("rooms/{room_id}/queue/youtube-playlist/{playlist_id}");
    if let Some(token) = page_token {
        let encoded = token
            .replace('%', "%25")
            .replace('+', "%2B")
            .replace('/', "%2F")
            .replace('=', "%3D");
        path.push_str(&format!("?pageToken={encoded}"));
    }
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_youtube_playlist_page(result, &playlist_id)
}

pub(super) fn is_playlist_id(value: &str) -> bool {
    (10..=128).contains(&value.len())
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
}

pub(super) fn is_page_token(value: &str) -> bool {
    (1..=512).contains(&value.len())
        && value.bytes().all(|byte| {
            byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-' | b'+' | b'/' | b'=')
        })
}
