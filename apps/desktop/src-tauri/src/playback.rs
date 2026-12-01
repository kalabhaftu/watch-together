use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{
    current_config, request_json, valid_utc_timestamp, validate_media_title, validate_media_url,
    ApiError, DesktopApiState,
};
#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_playback(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/playback"),
        None,
    )
    .await?;
    validate_playback_response(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_queue(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/queue"),
        None,
    )
    .await?;
    validate_room_queue(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_control_playback(
    room_id: String,
    command: String,
    expected_revision: u64,
    source_url: Option<String>,
    title: Option<String>,
    position_ms: Option<u64>,
    playback_rate: Option<f64>,
    loop_value: Option<bool>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_api_revision(expected_revision)?;
    let command_body = match command.as_str() {
        "load"
            if source_url.is_some()
                && title.is_some()
                && position_ms.is_none()
                && playback_rate.is_none()
                && loop_value.is_none() =>
        {
            let source_url = validate_media_url(source_url.as_deref().unwrap_or_default())?;
            let title = title.unwrap_or_default();
            validate_media_title(&title)?;
            json!({ "expectedRevision": expected_revision, "command": "load", "sourceUrl": source_url, "title": title })
        }
        "play" | "pause"
            if source_url.is_none()
                && title.is_none()
                && position_ms.is_none()
                && playback_rate.is_none()
                && loop_value.is_none() =>
        {
            json!({ "expectedRevision": expected_revision, "command": command })
        }
        "seek"
            if source_url.is_none()
                && title.is_none()
                && position_ms.is_some()
                && playback_rate.is_none()
                && loop_value.is_none() =>
        {
            let position_ms = position_ms.unwrap_or_default();
            if position_ms > 604_800_000 {
                return Err(ApiError::validation(
                    "Seek position must be within seven days.",
                ));
            }
            json!({ "expectedRevision": expected_revision, "command": "seek", "positionMs": position_ms })
        }
        "rate"
            if source_url.is_none()
                && title.is_none()
                && position_ms.is_none()
                && playback_rate.is_some()
                && loop_value.is_none() =>
        {
            let playback_rate = playback_rate.unwrap_or_default();
            if !playback_rate.is_finite() || !(0.25..=2.0).contains(&playback_rate) {
                return Err(ApiError::validation(
                    "Playback rate must be from 0.25 to 2.",
                ));
            }
            json!({ "expectedRevision": expected_revision, "command": "rate", "playbackRate": playback_rate })
        }
        "loop"
            if source_url.is_none()
                && title.is_none()
                && position_ms.is_none()
                && playback_rate.is_none()
                && loop_value.is_some() =>
        {
            json!({ "expectedRevision": expected_revision, "command": "loop", "loop": loop_value.unwrap_or_default() })
        }
        _ => return Err(ApiError::validation("Playback command is invalid.")),
    };

    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/playback/command"),
        Some(command_body),
    )
    .await?;
    validate_playback_response(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_add_queue_item(
    room_id: String,
    source_url: String,
    title: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let source_url = validate_media_url(&source_url)?;
    let mut body = json!({ "sourceUrl": source_url });
    if let Some(title) = title.filter(|value| !value.trim().is_empty()) {
        validate_media_title(&title)?;
        body["title"] = Value::String(title);
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue"),
        Some(body),
    )
    .await?;
    validate_queue_item_response(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_remove_queue_item(
    room_id: String,
    item_id: String,
    expected_revision: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&item_id)?;
    validate_api_revision(expected_revision)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue/{item_id}/remove"),
        Some(json!({ "expectedRevision": expected_revision })),
    )
    .await?;
    validate_room_queue(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_next_queue_item(
    room_id: String,
    expected_revision: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_api_revision(expected_revision)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue/next"),
        Some(json!({ "expectedRevision": expected_revision })),
    )
    .await?;
    validate_playback_response(result, &room_id)
}

fn validate_api_revision(value: u64) -> Result<(), ApiError> {
    if value > 2_147_483_646 {
        return Err(ApiError::validation("Revision is invalid."));
    }
    Ok(())
}

fn validate_playback_response(value: Value, expected_room_id: &str) -> Result<Value, ApiError> {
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

fn validate_room_queue(value: Value, expected_room_id: &str) -> Result<Value, ApiError> {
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

fn validate_queue_item_response(value: Value, expected_room_id: &str) -> Result<Value, ApiError> {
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
