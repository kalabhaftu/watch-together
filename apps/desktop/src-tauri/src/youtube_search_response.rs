use std::collections::HashSet;

use serde_json::{json, Value};

use super::youtube_video_response::validate_youtube_videos;
use crate::ApiError;

pub(super) fn validate_youtube_search_response(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    match response.get("status").and_then(Value::as_str) {
        Some("unavailable") => {
            let reason = response
                .get("reason")
                .and_then(Value::as_str)
                .filter(|reason| matches!(*reason, "not-configured" | "provider-error"))
                .ok_or_else(ApiError::response)?;
            Ok(json!({ "status": "unavailable", "reason": reason }))
        }
        Some("available") => {
            let items =
                validate_youtube_videos(response.get("items").ok_or_else(ApiError::response)?, 15)?;
            let mut ids = HashSet::new();
            if items
                .iter()
                .any(|item| !ids.insert(item["videoId"].as_str()))
            {
                return Err(ApiError::response());
            }
            Ok(json!({ "status": "available", "items": items }))
        }
        _ => Err(ApiError::response()),
    }
}
