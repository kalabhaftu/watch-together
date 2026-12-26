use std::collections::HashSet;

use serde_json::Value;

use crate::validation::{valid_utc_timestamp, validate_media_title, validate_room_id};
use crate::ApiError;

fn validate_screening(
    value: &Value,
    room_id: &str,
    screening_id: Option<&str>,
) -> Result<(), ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    let id = object
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let room = object
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    if object.len() != 7
        || !room.eq_ignore_ascii_case(room_id)
        || screening_id.is_some_and(|expected| !id.eq_ignore_ascii_case(expected))
    {
        return Err(ApiError::response());
    }
    validate_media_title(
        object
            .get("title")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;
    if !object
        .get("startsAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
        || !matches!(
            object.get("status").and_then(Value::as_str),
            Some("scheduled" | "cancelled")
        )
        || !matches!(
            object.get("rsvp"),
            Some(Value::Null) | Some(Value::String(_))
        )
        || object
            .get("rsvp")
            .and_then(Value::as_str)
            .is_some_and(|rsvp| !matches!(rsvp, "going" | "maybe" | "declined"))
    {
        return Err(ApiError::response());
    }
    let counts = object
        .get("counts")
        .and_then(Value::as_object)
        .ok_or_else(ApiError::response)?;
    if counts.len() != 3
        || ["going", "maybe", "declined"].iter().any(|key| {
            counts
                .get(*key)
                .and_then(Value::as_u64)
                .is_none_or(|count| count > 9_007_199_254_740_991)
        })
    {
        return Err(ApiError::response());
    }
    Ok(())
}

pub(super) fn screening_list(value: Value, room_id: &str) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    let screenings = object
        .get("screenings")
        .and_then(Value::as_array)
        .ok_or_else(ApiError::response)?;
    if object.len() != 1 || screenings.len() > 100 {
        return Err(ApiError::response());
    }
    let mut ids = HashSet::new();
    for screening in screenings {
        validate_screening(screening, room_id, None)?;
        let id = screening["id"].as_str().ok_or_else(ApiError::response)?;
        if !ids.insert(id.to_ascii_lowercase()) || screening["status"] != "scheduled" {
            return Err(ApiError::response());
        }
    }
    Ok(value)
}

pub(super) fn screening_result(
    value: Value,
    room_id: &str,
    screening_id: Option<&str>,
    status: &str,
) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let screening = object.get("screening").ok_or_else(ApiError::response)?;
    validate_screening(screening, room_id, screening_id)?;
    if screening["status"] != status {
        return Err(ApiError::response());
    }
    Ok(value)
}
