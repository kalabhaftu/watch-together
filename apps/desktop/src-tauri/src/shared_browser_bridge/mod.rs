mod server;
mod state;

pub(crate) use state::BridgeState;

use serde_json::{json, Value};
use tauri::State;

use crate::{
    api_transport::{ensure_current_config, request_shared_browser_grant},
    current_config, validate_room_id, ApiError, DesktopApiState,
};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_open_shared_browser_viewer(
    room_id: String,
    session_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&session_id)?;
    let room_id = room_id.to_ascii_lowercase();
    let session_id = session_id.to_ascii_lowercase();
    let config = current_config(&state)?;
    let (generation, stop) = state.shared_browser_bridge.begin(&room_id, &session_id)?;
    let result = async {
        let grant = request_shared_browser_grant(&config, &room_id, &session_id).await?;
        ensure_current_config(&state, &config)?;
        let expires_at = grant.expires_at.clone();
        let bridge = server::prepare(grant, &room_id, &session_id).await?;
        state.shared_browser_bridge.ensure_current(generation)?;
        let url = bridge.url().to_owned();
        bridge.run(stop, state.shared_browser_bridge.stop_sender(generation)?);
        Ok(json!({ "bridgeUrl": url, "expiresAt": expires_at }))
    }
    .await;
    if result.is_err() {
        state.shared_browser_bridge.end(generation);
    }
    result
}

#[tauri::command(rename_all = "camelCase")]
pub(super) fn desktop_close_shared_browser_viewer(
    room_id: String,
    session_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&session_id)?;
    state.shared_browser_bridge.close(&room_id, &session_id);
    Ok(())
}
