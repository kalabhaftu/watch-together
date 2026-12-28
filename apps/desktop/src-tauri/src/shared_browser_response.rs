use serde_json::Value;

use crate::validation::{valid_utc_timestamp, validate_room_id};
use crate::ApiError;

pub(super) fn validate_browser_session_response(
    value: Value,
    room_id: &str,
    session_id: Option<&str>,
) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    let session = response.get("session").ok_or_else(ApiError::response)?;
    if session.is_null() {
        return if session_id.is_none() {
            Ok(value)
        } else {
            Err(ApiError::response())
        };
    }
    let fields = session.as_object().ok_or_else(ApiError::response)?;
    let id = fields
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let room = fields
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    validate_room_id(room).map_err(|_| ApiError::response())?;
    let controller = fields
        .get("controllerUserId")
        .ok_or_else(ApiError::response)?;
    let started = fields.get("startedAt").ok_or_else(ApiError::response)?;
    if fields.len() != 7
        || !room.eq_ignore_ascii_case(room_id)
        || session_id.is_some_and(|expected| !id.eq_ignore_ascii_case(expected))
        || !matches!(
            fields.get("status").and_then(Value::as_str),
            Some("starting" | "running" | "stopping" | "ended" | "failed")
        )
        || !fields
            .get("revision")
            .and_then(Value::as_u64)
            .is_some_and(|n| (1..=9_007_199_254_740_991).contains(&n))
        || (!controller.is_null()
            && !controller
                .as_str()
                .is_some_and(|id| validate_room_id(id).is_ok()))
        || (!started.is_null() && !started.as_str().is_some_and(valid_utc_timestamp))
        || !fields
            .get("expiresAt")
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(value)
}
