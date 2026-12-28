use super::access::PlaybackAccess;
use super::hls;
use super::session::{new_capability, Session};
use crate::media_library_download::ensure_active_account;
use crate::media_library_response::read_media_asset_by_id;
use crate::{
    current_config, request_bounded_bytes, request_json, validate_room_id, ApiError,
    DesktopApiState,
};
use reqwest::Method;
use tauri::State;

const SUBTITLE_BYTES: usize = 512 * 1024;

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_open_private_playback(
    asset_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<PlaybackAccess, ApiError> {
    validate_room_id(&asset_id)?;
    validate_room_id(&expected_account_id)?;
    let asset_id = asset_id.to_ascii_lowercase();
    let account_id = expected_account_id.to_ascii_lowercase();
    let generation = state.private_playback.begin()?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &account_id).await?;
    let library = request_json(&config, Method::GET, "media-library", None).await?;
    let asset = read_media_asset_by_id(&library, &asset_id)?;
    let name = asset.file_name.to_ascii_lowercase();
    let content_type = if name.ends_with(".mp4") {
        Some("video/mp4")
    } else if name.ends_with(".webm") {
        Some("video/webm")
    } else {
        None
    };
    let has_hls = hls::available(&config, None, &asset_id).await?;
    if content_type.is_none() && !has_hls {
        return Err(ApiError::validation(
            "No adaptive playback version is available yet. Check the video processing status.",
        ));
    }
    ensure_active_account(&config, &account_id).await?;
    let capability = new_capability()?;
    state.private_playback.install(
        generation,
        Session {
            capability: capability.clone(),
            account_id,
            asset_id,
            room_id: None,
            content_type,
            size: asset.file_size_bytes,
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

#[tauri::command(rename_all = "camelCase")]
pub(crate) fn desktop_close_private_playback(
    capability: String,
    state: State<'_, DesktopApiState>,
) {
    state.private_playback.close(&capability);
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_private_subtitle_list(
    capability: String,
    state: State<'_, DesktopApiState>,
) -> Result<serde_json::Value, ApiError> {
    let session = state.private_playback.session(&capability)?;
    if session.is_room_relay {
        return Err(ApiError::response());
    }
    let _guard = state
        .private_playback
        .acquire()
        .ok_or_else(|| ApiError::validation("Too many private playback requests. Try again."))?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &session.account_id).await?;
    let response = request_json(
        &config,
        Method::GET,
        &match &session.room_id {
            Some(room_id) => format!("room-media/{room_id}/{}/subtitles", session.asset_id),
            None => format!("media-library/{}/subtitles", session.asset_id),
        },
        None,
    )
    .await?;
    state.private_playback.session(&capability)?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_private_subtitle_content(
    capability: String,
    subtitle_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<String, ApiError> {
    validate_room_id(&subtitle_id)?;
    let session = state.private_playback.session(&capability)?;
    if session.is_room_relay {
        return Err(ApiError::response());
    }
    let _guard = state
        .private_playback
        .acquire()
        .ok_or_else(|| ApiError::validation("Too many private playback requests. Try again."))?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &session.account_id).await?;
    let bytes = request_bounded_bytes(
        &config,
        Method::GET,
        &match &session.room_id {
            Some(room_id) => format!(
                "room-media/{room_id}/{}/subtitles/{}",
                session.asset_id,
                subtitle_id.to_ascii_lowercase()
            ),
            None => format!(
                "media-library/{}/subtitles/{}",
                session.asset_id,
                subtitle_id.to_ascii_lowercase()
            ),
        },
        None,
        "text/vtt",
        None,
        "text/vtt",
        SUBTITLE_BYTES,
    )
    .await?;
    state.private_playback.session(&capability)?;
    String::from_utf8(bytes).map_err(|_| ApiError::response())
}
