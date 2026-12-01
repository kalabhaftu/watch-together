use serde_json::Value;

use crate::validation::validate_room_id;
use crate::{valid_utc_timestamp, validate_media_title, validate_media_url, ApiError};

pub(super) fn validate_room_queue(value: Value, expected_room_id: &str) -> Result<Value, ApiError> {
    let queue = value.as_object().ok_or_else(ApiError::response)?;
    if queue.len() != 3 {
        return Err(ApiError::response());
    }
    let items = queue
        .get("items")
        .and_then(Value::as_array)
        .filter(|items| items.len() <= 100)
        .ok_or_else(ApiError::response)?;
    queue
        .get("revision")
        .and_then(Value::as_u64)
        .filter(|value| *value <= 2_147_483_646)
        .ok_or_else(ApiError::response)?;
    let current_item = queue
        .get("currentQueueItemId")
        .ok_or_else(ApiError::response)?;
    if !current_item.is_null() {
        validate_room_id(current_item.as_str().ok_or_else(ApiError::response)?)
            .map_err(|_| ApiError::response())?;
    }
    for item in items {
        validate_queue_item(item, expected_room_id)?;
    }
    Ok(value)
}

fn validate_queue_item(value: &Value, expected_room_id: &str) -> Result<(), ApiError> {
    let item = value.as_object().ok_or_else(ApiError::response)?;
    if item.len() != 7 {
        return Err(ApiError::response());
    }
    for field in ["id", "addedByUserId"] {
        validate_room_id(
            item.get(field)
                .and_then(Value::as_str)
                .ok_or_else(ApiError::response)?,
        )
        .map_err(|_| ApiError::response())?;
    }
    let room_id = item
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(room_id).map_err(|_| ApiError::response())?;
    if !room_id.eq_ignore_ascii_case(expected_room_id) {
        return Err(ApiError::response());
    }
    validate_media_url(
        item.get("sourceUrl")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;
    validate_media_title(
        item.get("title")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;
    item.get("position")
        .and_then(Value::as_u64)
        .filter(|value| *value < 100)
        .ok_or_else(ApiError::response)?;
    if !item
        .get("addedAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

pub(super) fn validate_queue_item_response(
    value: Value,
    expected_room_id: &str,
) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 2 {
        return Err(ApiError::response());
    }
    validate_queue_item(
        response.get("item").ok_or_else(ApiError::response)?,
        expected_room_id,
    )?;
    response
        .get("revision")
        .and_then(Value::as_u64)
        .filter(|value| *value <= 2_147_483_646)
        .ok_or_else(ApiError::response)?;
    Ok(value)
}
