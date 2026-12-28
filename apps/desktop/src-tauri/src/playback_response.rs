use serde_json::{json, Value};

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
    if playback.len() != 11 {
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
    let source = playback.get("source").ok_or_else(ApiError::response)?;
    normalize_playback_source(source, expected_room_id).map_err(|_| ApiError::response())?;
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
    match playback.get("streamSessionId") {
        Some(Value::Null) => {}
        Some(Value::String(session_id)) => {
            validate_room_id(session_id).map_err(|_| ApiError::response())?
        }
        _ => return Err(ApiError::response()),
    }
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

fn room_hls_path(value: &str, expected_room_id: &str) -> Option<String> {
    if value.len() > 128 {
        return None;
    }
    let parts: Vec<_> = value.split('/').collect();
    if parts.len() != 6
        || parts[0] != ""
        || parts[1] != "api"
        || parts[2] != "room-hls"
        || parts[5] != "master.m3u8"
        || !parts[3].eq_ignore_ascii_case(expected_room_id)
        || validate_room_id(parts[3]).is_err()
        || validate_room_id(parts[4]).is_err()
    {
        return None;
    }
    Some(format!(
        "/api/room-hls/{}/{}/master.m3u8",
        parts[3].to_ascii_lowercase(),
        parts[4].to_ascii_lowercase()
    ))
}

pub(super) fn normalize_playback_source(value: &Value, room_id: &str) -> Result<Value, ApiError> {
    let source = value
        .as_object()
        .ok_or_else(|| ApiError::validation("Playback source is invalid."))?;
    match source.get("kind").and_then(Value::as_str) {
        Some("url") if source.len() == 2 => {
            let url = source
                .get("url")
                .and_then(Value::as_str)
                .ok_or_else(|| ApiError::validation("Playback source is invalid."))?;
            let url = match room_hls_path(url, room_id) {
                Some(path) => path,
                None => validate_media_url(url)?,
            };
            Ok(json!({ "kind": "url", "url": url }))
        }
        Some("local-file")
            if source.len() == 2 || (source.len() == 3 && source.contains_key("fileName")) =>
        {
            let file_name = match source.get("fileName") {
                Some(value) => Some(
                    value
                        .as_str()
                        .filter(|name| {
                            !name.trim().is_empty()
                                && name.chars().count() <= 255
                                && *name != "."
                                && *name != ".."
                                && !name
                                    .chars()
                                    .any(|c| c == '/' || c == '\\' || c.is_control())
                        })
                        .ok_or_else(|| ApiError::validation("Playback file name is invalid."))?,
                ),
                None => None,
            };
            let fingerprint = source
                .get("fingerprint")
                .and_then(Value::as_object)
                .filter(|fingerprint| fingerprint.len() == 2)
                .ok_or_else(|| ApiError::validation("Playback source is invalid."))?;
            if fingerprint.get("algorithm").and_then(Value::as_str) != Some("sha-256-sampled-v1") {
                return Err(ApiError::validation("Playback source is invalid."));
            }
            let digest = fingerprint
                .get("digestHex")
                .and_then(Value::as_str)
                .filter(|digest| {
                    digest.len() == 64
                        && digest
                            .bytes()
                            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
                })
                .ok_or_else(|| ApiError::validation("Playback source is invalid."))?;
            let mut normalized = json!({
                "kind": "local-file",
                "fingerprint": { "algorithm": "sha-256-sampled-v1", "digestHex": digest }
            });
            if let Some(name) = file_name {
                normalized["fileName"] = json!(name);
            }
            Ok(normalized)
        }
        _ => Err(ApiError::validation("Playback source is invalid.")),
    }
}
