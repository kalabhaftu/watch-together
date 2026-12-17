use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::{current_config, request_json, validate_room_id, ApiError, DesktopApiState};

const MAX_ROOM_NAME_LENGTH: usize = 128;
const MAX_TOKEN_LENGTH: usize = 8_192;
const FINGERPRINT_LENGTH: usize = 64;

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_playback_stream_token(
    room_id: String,
    role: String,
    source_fingerprint: String,
    stream_session_id: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_fingerprint(&source_fingerprint)?;
    match role.as_str() {
        "publisher" if stream_session_id.is_none() => {}
        "subscriber"
            if stream_session_id
                .as_deref()
                .is_some_and(valid_stream_session_id) => {}
        _ => return Err(ApiError::validation("Playback stream request is invalid.")),
    }

    let room_id = room_id.to_ascii_lowercase();
    let request_body = match (role.as_str(), stream_session_id.as_deref()) {
        ("publisher", None) => json!({
            "role": "publisher",
            "sourceFingerprint": source_fingerprint,
        }),
        ("subscriber", Some(session_id)) => json!({
            "role": "subscriber",
            "sourceFingerprint": source_fingerprint,
            "streamSessionId": session_id,
        }),
        _ => return Err(ApiError::validation("Playback stream request is invalid.")),
    };

    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/playback-stream-token"),
        Some(request_body),
    )
    .await?;
    validate_token_response(
        &response,
        &room_id,
        role.as_str(),
        &source_fingerprint,
        stream_session_id.as_deref(),
    )?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_stop_playback_stream(
    room_id: String,
    source_fingerprint: String,
    stream_session_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_fingerprint(&source_fingerprint)?;
    if !valid_stream_session_id(&stream_session_id) {
        return Err(ApiError::validation("Playback stream session is invalid."));
    }

    let room_id = room_id.to_ascii_lowercase();
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/playback-stream/stop"),
        Some(json!({
            "sourceFingerprint": source_fingerprint,
            "streamSessionId": stream_session_id,
        })),
    )
    .await?;
    let object = response.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 || object.get("stopped") != Some(&Value::Bool(true)) {
        return Err(ApiError::response());
    }
    Ok(response)
}

fn validate_token_response(
    value: &Value,
    room_id: &str,
    expected_role: &str,
    expected_fingerprint: &str,
    requested_session_id: Option<&str>,
) -> Result<(), ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 7
        || object.get("role").and_then(Value::as_str) != Some(expected_role)
        || object.get("sourceFingerprint").and_then(Value::as_str) != Some(expected_fingerprint)
    {
        return Err(ApiError::response());
    }

    let session_id = object
        .get("streamSessionId")
        .and_then(Value::as_str)
        .filter(|value| valid_stream_session_id(value))
        .ok_or_else(ApiError::response)?;
    if requested_session_id.is_some_and(|requested| requested != session_id) {
        return Err(ApiError::response());
    }

    let expected_room_name = format!("watch-playback:{room_id}:{session_id}");
    let room_name = object
        .get("roomName")
        .and_then(Value::as_str)
        .filter(|value| value.len() <= MAX_ROOM_NAME_LENGTH)
        .ok_or_else(ApiError::response)?;
    if room_name != expected_room_name
        || room_name.trim() != room_name
        || room_name.chars().any(char::is_control)
    {
        return Err(ApiError::response());
    }

    let server_url = object
        .get("serverUrl")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !crate::room_livekit::valid_server_url(server_url) {
        return Err(ApiError::response());
    }

    let token = object
        .get("token")
        .and_then(Value::as_str)
        .filter(|value| value.len() <= MAX_TOKEN_LENGTH)
        .ok_or_else(ApiError::response)?;
    if !crate::room_livekit::valid_jwt_shape(token) {
        return Err(ApiError::response());
    }

    if !object
        .get("expiresAt")
        .and_then(Value::as_str)
        .is_some_and(is_future_stream_expiry)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn is_future_stream_expiry(value: &str) -> bool {
    let Some(expires_at_ms) = parse_iso_utc_millis(value) else {
        return false;
    };
    let Ok(now) = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH) else {
        return false;
    };
    let now_ms = now.as_millis() as i128;
    expires_at_ms > now_ms && expires_at_ms <= now_ms + 120_000
}

fn parse_iso_utc_millis(value: &str) -> Option<i128> {
    let bytes = value.as_bytes();
    if bytes.len() != 24
        || bytes[4] != b'-'
        || bytes[7] != b'-'
        || bytes[10] != b'T'
        || bytes[13] != b':'
        || bytes[16] != b':'
        || bytes[19] != b'.'
        || bytes[23] != b'Z'
        || bytes.iter().enumerate().any(|(index, byte)| {
            !matches!(index, 4 | 7 | 10 | 13 | 16 | 19 | 23) && !byte.is_ascii_digit()
        })
    {
        return None;
    }

    let year = value[0..4].parse::<i64>().ok()?;
    let month = value[5..7].parse::<i64>().ok()?;
    let day = value[8..10].parse::<i64>().ok()?;
    let hour = value[11..13].parse::<i64>().ok()?;
    let minute = value[14..16].parse::<i64>().ok()?;
    let second = value[17..19].parse::<i64>().ok()?;
    let millis = value[20..23].parse::<i64>().ok()?;

    if year == 0 || !(1..=12).contains(&month) || hour > 23 || minute > 59 || second > 59 {
        return None;
    }
    let month_days = match month {
        2 if is_leap_year(year) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    };
    if !(1..=month_days).contains(&day) {
        return None;
    }

    let days = days_from_civil(year, month, day);
    Some(
        i128::from(days) * 86_400_000
            + i128::from(hour) * 3_600_000
            + i128::from(minute) * 60_000
            + i128::from(second) * 1_000
            + i128::from(millis),
    )
}

fn is_leap_year(year: i64) -> bool {
    year % 4 == 0 && (year % 100 != 0 || year % 400 == 0)
}

fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let adjusted_year = year - i64::from(month <= 2);
    let era = adjusted_year.div_euclid(400);
    let year_of_era = adjusted_year - era * 400;
    let adjusted_month = month + if month > 2 { -3 } else { 9 };
    let day_of_year = (153 * adjusted_month + 2) / 5 + day - 1;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    era * 146_097 + day_of_era - 719_468
}

fn validate_fingerprint(value: &str) -> Result<(), ApiError> {
    if value.len() != FINGERPRINT_LENGTH
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    {
        return Err(ApiError::validation("Source fingerprint is invalid."));
    }
    Ok(())
}

fn valid_stream_session_id(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 36
        && bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            14 => matches!(*byte, b'1'..=b'8'),
            19 => matches!(*byte, b'8'..=b'9' | b'a'..=b'b' | b'A'..=b'B'),
            _ => byte.is_ascii_hexdigit(),
        })
}
