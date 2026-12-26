use serde_json::{json, Value};

use crate::ApiError;

pub(super) fn validate_youtube_videos(
    items: &Value,
    maximum: usize,
) -> Result<Vec<Value>, ApiError> {
    let items = items
        .as_array()
        .filter(|items| items.len() <= maximum)
        .ok_or_else(ApiError::response)?;
    let mut checked = Vec::with_capacity(items.len());
    for item in items {
        let video_id = item
            .get("videoId")
            .and_then(Value::as_str)
            .filter(|id| {
                id.len() == 11
                    && id
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
            })
            .ok_or_else(ApiError::response)?;
        let title = item
            .get("title")
            .and_then(Value::as_str)
            .filter(|title| {
                !title.trim().is_empty()
                    && title.chars().count() <= 120
                    && title.len() <= 480
                    && !title.chars().any(|ch| ch <= '\u{1f}' || ch == '\u{7f}')
            })
            .ok_or_else(ApiError::response)?;
        checked.push(json!({ "videoId": video_id, "title": title.trim() }));
    }
    Ok(checked)
}
