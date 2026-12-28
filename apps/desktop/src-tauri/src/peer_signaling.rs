use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::{current_config, request_json, validate_room_id, ApiError, DesktopApiState};

fn validate_scope(fingerprint: &str, revision: u64) -> Result<(), ApiError> {
    if fingerprint.len() != 64
        || !fingerprint
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
        || revision > 9_007_199_254_740_991
    {
        return Err(ApiError::validation("Invalid peer playback scope."));
    }
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_receive_peer_signals(
    room_id: String,
    fingerprint: String,
    revision: u64,
    peer_id: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_scope(&fingerprint, revision)?;
    let mut path =
        format!("rooms/{room_id}/p2p-signals?fingerprint={fingerprint}&revision={revision}");
    if let Some(id) = peer_id {
        validate_room_id(&id)?;
        path.push_str("&peerId=");
        path.push_str(&id);
    }
    request_json(&current_config(&state)?, Method::GET, &path, None).await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_send_peer_signal(
    room_id: String,
    envelope: Value,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let fingerprint = envelope
        .get("fingerprint")
        .and_then(Value::as_str)
        .ok_or_else(|| ApiError::validation("Invalid peer playback scope."))?;
    let revision = envelope
        .get("revision")
        .and_then(Value::as_u64)
        .ok_or_else(|| ApiError::validation("Invalid peer playback scope."))?;
    validate_scope(fingerprint, revision)?;
    for key in ["peerId", "targetUserId"] {
        validate_room_id(
            envelope
                .get(key)
                .and_then(Value::as_str)
                .ok_or_else(|| ApiError::validation("Invalid peer identifier."))?,
        )?;
    }
    if !envelope.get("signal").is_some_and(Value::is_object)
        || serde_json::to_vec(&envelope).map_or(true, |bytes| bytes.len() > 50_000)
    {
        return Err(ApiError::validation("Invalid peer signal."));
    }
    let path = format!("rooms/{room_id}/p2p-signals");
    request_json(
        &current_config(&state)?,
        Method::POST,
        &path,
        Some(envelope),
    )
    .await
}
