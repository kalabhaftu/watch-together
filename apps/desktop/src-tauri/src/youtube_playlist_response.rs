use serde_json::{json, Value};

use super::youtube_playlist::{is_page_token, is_playlist_id};
use super::youtube_video_response::validate_youtube_videos;
use crate::ApiError;

pub(super) fn validate_youtube_playlist_page(
    value: Value,
    playlist_id: &str,
) -> Result<Value, ApiError> {
    let page = value.as_object().ok_or_else(ApiError::response)?;
    match page.get("status").and_then(Value::as_str) {
        Some("unavailable") => {
            let reason = page
                .get("reason")
                .and_then(Value::as_str)
                .filter(|reason| {
                    matches!(*reason, "not-configured" | "provider-error" | "not-found")
                })
                .ok_or_else(ApiError::response)?;
            Ok(json!({ "status": "unavailable", "reason": reason }))
        }
        Some("available") => {
            if !is_playlist_id(playlist_id)
                || page.get("playlistId").and_then(Value::as_str) != Some(playlist_id)
            {
                return Err(ApiError::response());
            }
            let checked =
                validate_youtube_videos(page.get("items").ok_or_else(ApiError::response)?, 20)?;
            let next = page.get("nextPageToken").ok_or_else(ApiError::response)?;
            if !next.is_null() && !next.as_str().is_some_and(is_page_token) {
                return Err(ApiError::response());
            }
            Ok(
                json!({ "status": "available", "playlistId": playlist_id, "items": checked, "nextPageToken": next }),
            )
        }
        _ => Err(ApiError::response()),
    }
}
