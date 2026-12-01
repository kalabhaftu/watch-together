use serde_json::Value;

use crate::validation::validate_room_id;
use crate::{valid_utc_timestamp, validate_media_title, validate_media_url, ApiError};

pub(super) fn validate_playback_response(
    value: Value,
    expected_room_id: &str,
) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 2
        || !response
            .get("serverTime")
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    let playback = response.get("playback").ok_or_else(ApiError::response)?;
    if !playback.is_null() {
        validate_playback_snapshot(playback, expected_room_id)?;
    }
    Ok(value)
}

fn validate_playback_snapshot(value: &Value, expected_room_id: &str) -> Result<(), ApiError> {
    let playback = value.as_object().ok_or_else(ApiError::response)?;
    if playback.len() != 10 {
        return Err(ApiError::response());
    }
    let room_id = playback
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(room_id).map_err(|_| ApiError::response())?;
    if !room_id.eq_ignore_ascii_case(expected_room_id) {
        return Err(ApiError::response());
    }
    playback
        .get("revision")
        .and_then(Value::as_u64)
        .filter(|value| *value <= 2_147_483_646)
        .ok_or_else(ApiError::response)?;
    let source_url = playback
        .get("sourceUrl")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_media_url(source_url).map_err(|_| ApiError::response())?;
    let title = playback
        .get("title")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_media_title(title).map_err(|_| ApiError::response())?;
    playback
        .get("positionMs")
        .and_then(Value::as_u64)
        .filter(|value| *value <= 604_800_000)
        .ok_or_else(ApiError::response)?;
    playback
        .get("isPlaying")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    playback
        .get("playbackRate")
        .and_then(Value::as_f64)
        .filter(|value| value.is_finite() && (0.25..=2.0).contains(value))
        .ok_or_else(ApiError::response)?;
    playback
        .get("loop")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    let queue_item_id = playback
        .get("currentQueueItemId")
        .ok_or_else(ApiError::response)?;
    if !queue_item_id.is_null() {
        validate_room_id(queue_item_id.as_str().ok_or_else(ApiError::response)?)
            .map_err(|_| ApiError::response())?;
    }
    if !playback
        .get("updatedAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}
