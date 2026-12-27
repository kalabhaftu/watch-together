use serde::Serialize;
use tauri::State;

use super::session::{new_capability, Session};
use crate::media_library_download::ensure_active_account;
use crate::ApiError;
use crate::{current_config, request_room_playback_info, validate_room_id, DesktopApiState};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct RoomPlaybackAccess {
    capability: String,
    url: String,
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_open_room_media_playback(
    room_id: String,
    asset_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<RoomPlaybackAccess, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&asset_id)?;
    validate_room_id(&expected_account_id)?;
    let room_id = room_id.to_ascii_lowercase();
    let asset_id = asset_id.to_ascii_lowercase();
    let account_id = expected_account_id.to_ascii_lowercase();
    let generation = state.private_playback.begin()?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &account_id).await?;
    // The API verifies room membership and the live share before returning even one byte.
    let (content_type, size) = request_room_playback_info(&config, &room_id, &asset_id).await?;
    ensure_active_account(&config, &account_id).await?;
    let capability = new_capability()?;
    state.private_playback.install(
        generation,
        Session {
            capability: capability.clone(),
            account_id,
            asset_id,
            room_id: Some(room_id),
            content_type,
            size,
        },
    )?;
    #[cfg(windows)]
    let url = format!("http://watch-private.localhost/{capability}");
    #[cfg(not(windows))]
    let url = format!("watch-private://localhost/{capability}");
    Ok(RoomPlaybackAccess { capability, url })
}
