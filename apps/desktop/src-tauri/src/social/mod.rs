pub(crate) mod blocks;
pub(crate) mod direct_message_events;
pub(crate) mod direct_message_pins;
pub(crate) mod direct_message_search;
pub(crate) mod direct_message_typing;
mod direct_message_validation;
pub(crate) mod direct_messages;
pub(crate) mod friend_search;
pub(crate) mod friends;

use crate::validation::validate_room_id;
use crate::ApiError;
use serde_json::Value;

fn validate_profile_summary(value: &Value) -> Result<(), ApiError> {
    let profile = value.as_object().ok_or_else(ApiError::response)?;
    if profile.len() != 3 {
        return Err(ApiError::response());
    }
    let id = profile
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    let username = profile
        .get("username")
        .and_then(Value::as_str)
        .filter(|value| {
            (3..=24).contains(&value.len())
                && value
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
        })
        .ok_or_else(ApiError::response)?;
    let _username = username;
    let display_name = profile
        .get("displayName")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty() && value.chars().count() <= 50)
        .ok_or_else(ApiError::response)?;
    let _display_name = display_name;
    Ok(())
}
