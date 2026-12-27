use crate::{valid_utc_timestamp, validate_room_id, ApiError};
use serde::Deserialize;
use serde_json::Value;

pub(crate) const MAX_TRACK_BYTES: usize = 512 * 1024;
pub(crate) const MAX_TRACKS: usize = 8;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SubtitleInput {
    pub(crate) language: String,
    pub(crate) label: String,
    pub(crate) content: String,
}

pub(crate) fn valid_language(value: &str) -> bool {
    let mut parts = value.split('-');
    let Some(first) = parts.next() else {
        return false;
    };
    value.len() <= 35
        && (2..=3).contains(&first.len())
        && first.bytes().all(|b| b.is_ascii_alphabetic())
        && parts.clone().count() <= 4
        && parts.all(|part| {
            (2..=8).contains(&part.len()) && part.bytes().all(|b| b.is_ascii_alphanumeric())
        })
}

pub(crate) fn validate_track(value: &Value) -> Result<(), ApiError> {
    let track = value
        .as_object()
        .filter(|v| v.len() == 5)
        .ok_or_else(ApiError::response)?;
    let id = track
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if validate_room_id(id).is_err()
        || !track
            .get("language")
            .and_then(Value::as_str)
            .is_some_and(valid_language)
        || !track.get("label").and_then(Value::as_str).is_some_and(|v| {
            !v.trim().is_empty()
                && v.encode_utf16().count() <= 64
                && !v.chars().any(char::is_control)
        })
        || !track
            .get("sizeBytes")
            .and_then(Value::as_u64)
            .is_some_and(|v| (1..=MAX_TRACK_BYTES as u64).contains(&v))
        || !track
            .get("createdAt")
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

pub(crate) fn validate_input(input: &SubtitleInput) -> Result<(), ApiError> {
    if !valid_language(&input.language)
        || input.label.trim().is_empty()
        || input.label.encode_utf16().count() > 64
        || input.label.chars().any(char::is_control)
        || input.content.len() > MAX_TRACK_BYTES
        || !input.content.starts_with("WEBVTT")
    {
        return Err(ApiError::validation(
            "Check the subtitle language, label and WebVTT content.",
        ));
    }
    Ok(())
}
