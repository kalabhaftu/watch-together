use serde_json::{json, Value};
use tauri::State;

use super::playback::validate_api_revision;
use super::playback_request::request_identified_playback;
use super::playback_response::validate_playback_response;
use crate::validation::validate_room_id;
use crate::{current_config, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_complete_playback(
    room_id: String,
    request_id: String,
    expected_revision: u64,
    position_ms: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_api_revision(expected_revision)?;
    if position_ms > 604_800_000 {
        return Err(ApiError::validation(
            "Playback end position must be within seven days.",
        ));
    }
    let result = request_identified_playback(
        &current_config(&state)?,
        &format!("rooms/{room_id}/playback/complete"),
        json!({ "expectedRevision": expected_revision, "positionMs": position_ms }),
        &request_id,
    )
    .await?;
    validate_playback_response(result, &room_id)
}
