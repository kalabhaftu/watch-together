use serde_json::{json, Value};

use crate::ApiError;

pub(super) fn validate_youtube_eligibility(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    let status = response
        .get("status")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;

    match status {
        "allowed" if response.len() == 1 => Ok(json!({ "status": "allowed" })),
        "blocked" if response.len() == 2 => {
            let reason = response
                .get("reason")
                .and_then(Value::as_str)
                .filter(|reason| {
                    matches!(
                        *reason,
                        "made-for-kids" | "embedding-disabled" | "video-unavailable"
                    )
                })
                .ok_or_else(ApiError::response)?;
            Ok(json!({ "status": "blocked", "reason": reason }))
        }
        "unavailable" if response.len() == 2 => {
            let reason = response
                .get("reason")
                .and_then(Value::as_str)
                .filter(|reason| matches!(*reason, "not-configured" | "provider-error"))
                .ok_or_else(ApiError::response)?;
            Ok(json!({ "status": "unavailable", "reason": reason }))
        }
        _ => Err(ApiError::response()),
    }
}
