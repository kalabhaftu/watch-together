use tauri::State;

use super::access::PlaybackAccess;
use super::hls;
use super::session::{new_capability, Session};
use crate::media_library_download::ensure_active_account;
use crate::ApiError;
use crate::{current_config, request_room_playback_info, validate_room_id, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_open_room_media_playback(
    room_id: String,
    asset_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<PlaybackAccess, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&asset_id)?;
    validate_room_id(&expected_account_id)?;
    let room_id = room_id.to_ascii_lowercase();
    let asset_id = asset_id.to_ascii_lowercase();
    let account_id = expected_account_id.to_ascii_lowercase();
    let generation = state.private_playback.begin()?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &account_id).await?;
    // The HLS endpoint verifies membership and the live share. Non-native shares
    // have no original playback endpoint, so retain only the HLS capability.
    let has_hls = hls::available(&config, Some(&room_id), &asset_id).await?;
    let (content_type, size) = match request_room_playback_info(&config, &room_id, &asset_id).await
    {
        Ok((content_type, size)) => (Some(content_type), size),
        Err(error) if has_hls && error.status == Some(404) => (None, 0),
        Err(error) => return Err(error),
    };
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
            has_hls,
            is_room_relay: false,
        },
    )?;
    Ok(PlaybackAccess::new(
        capability,
        has_hls,
        content_type.is_some(),
    ))
}
