use reqwest::Method;
use tauri::{
    http::{Request, Response},
    Manager, State,
};

use super::{
    access::PlaybackAccess,
    hls,
    session::{new_capability, Session},
};
use crate::media_library_download::ensure_active_account;
use crate::{current_config, request_bounded_bytes, validate_room_id, ApiError, DesktopApiState};

const PLAYLIST_TYPE: &str = "application/vnd.apple.mpegurl";
const MAX_PLAYLIST_BYTES: usize = 64 * 1024;
const MAX_SEGMENT_BYTES: usize = 4 * 1024 * 1024;

pub(super) fn file_type(file: &str) -> Option<(&'static str, usize)> {
    if file == "master.m3u8" {
        return Some((PLAYLIST_TYPE, MAX_PLAYLIST_BYTES));
    }
    let (prefix, extension) = file.rsplit_once('.')?;
    let valid_track = |value: &str| {
        (1..=4).contains(&value.len())
            && !value.starts_with('0')
            && value.bytes().all(|b| b.is_ascii_digit())
    };
    if extension == "m3u8" && prefix.strip_prefix("playlist-").is_some_and(valid_track) {
        return Some((PLAYLIST_TYPE, MAX_PLAYLIST_BYTES));
    }
    if extension != "m4s" {
        return None;
    }
    if prefix.strip_prefix("init-").is_some_and(valid_track) {
        return Some(("video/mp4", MAX_SEGMENT_BYTES));
    }
    let (track, sequence) = prefix.strip_prefix("segment-")?.split_once('-')?;
    if valid_track(track)
        && (1..=12).contains(&sequence.len())
        && sequence.bytes().all(|b| b.is_ascii_digit())
    {
        Some(("video/mp4", MAX_SEGMENT_BYTES))
    } else {
        None
    }
}

fn failure(status: u16) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header("cache-control", "no-store")
        .body(Vec::new())
        .expect("valid static response")
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_open_room_hls_relay(
    room_id: String,
    relay_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<PlaybackAccess, ApiError> {
    for id in [&room_id, &relay_id, &expected_account_id] {
        validate_room_id(id)?;
    }
    let room_id = room_id.to_ascii_lowercase();
    let relay_id = relay_id.to_ascii_lowercase();
    let account_id = expected_account_id.to_ascii_lowercase();
    let generation = state.private_playback.begin()?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &account_id).await?;
    // The API checks room membership and that this is the current relay.
    request_bounded_bytes(
        &config,
        Method::GET,
        &format!("rooms/{room_id}/hls-relay/{relay_id}/master.m3u8"),
        None,
        PLAYLIST_TYPE,
        None,
        PLAYLIST_TYPE,
        MAX_PLAYLIST_BYTES,
    )
    .await?;
    ensure_active_account(&config, &account_id).await?;
    let capability = new_capability()?;
    state.private_playback.install(
        generation,
        Session {
            capability: capability.clone(),
            account_id,
            asset_id: relay_id,
            room_id: Some(room_id),
            content_type: None,
            size: 0,
            has_hls: true,
            is_room_relay: true,
        },
    )?;
    Ok(PlaybackAccess::new(capability, true, false))
}

pub(super) async fn serve(
    app: &tauri::AppHandle,
    request: &Request<Vec<u8>>,
    capability: &str,
    file: &str,
) -> Response<Vec<u8>> {
    let Some((content_type, limit)) = file_type(file) else {
        return failure(404);
    };
    let origin = match request.headers().get("origin") {
        Some(value) => match value.to_str() {
            Ok(origin) if hls::allowed_origin(origin) => Some(origin),
            _ => return failure(403),
        },
        None => None,
    };
    let state = app.state::<DesktopApiState>();
    let Ok(session) = state.private_playback.session(capability) else {
        return failure(404);
    };
    let Some(room_id) = session.room_id.as_deref().filter(|_| session.is_room_relay) else {
        return failure(404);
    };
    let Some(_guard) = state.private_playback.acquire() else {
        return failure(503);
    };
    let Ok(config) = current_config(&state) else {
        return failure(403);
    };
    if ensure_active_account(&config, &session.account_id)
        .await
        .is_err()
    {
        return failure(403);
    }
    let path = format!("rooms/{room_id}/hls-relay/{}/{file}", session.asset_id);
    let bytes = match request_bounded_bytes(
        &config,
        Method::GET,
        &path,
        None,
        content_type,
        None,
        content_type,
        limit,
    )
    .await
    {
        Ok(bytes) => bytes,
        Err(error) => {
            return failure(
                error
                    .status
                    .filter(|s| matches!(s, 401 | 403 | 404))
                    .unwrap_or(502),
            )
        }
    };
    if state.private_playback.session(capability).is_err() {
        return failure(403);
    }
    let mut response = Response::builder()
        .status(200)
        .header("content-type", content_type)
        .header("content-length", bytes.len())
        .header("cache-control", "private, no-store")
        .header("x-content-type-options", "nosniff")
        .header("vary", "Origin");
    if let Some(origin) = origin {
        response = response.header("access-control-allow-origin", origin);
    }
    response.body(bytes).unwrap_or_else(|_| failure(500))
}
