use super::session::valid_capability;
use crate::api_transport::ApiConfig;
use crate::media_library_download::ensure_active_account;
use crate::{current_config, request_bounded_bytes, ApiError, DesktopApiState};
use reqwest::Method;
use tauri::{
    http::{Request, Response},
    Manager,
};

const PLAYLIST_TYPE: &str = "application/vnd.apple.mpegurl";
const MAX_PLAYLIST_BYTES: usize = 1024 * 1024;
const MAX_SEGMENT_BYTES: usize = 32 * 1024 * 1024;

fn api_path(room_id: Option<&str>, asset_id: &str, suffix: &str) -> String {
    match room_id {
        Some(room_id) => format!("room-media/{room_id}/{asset_id}/hls/{suffix}"),
        None => format!("media-library/{asset_id}/hls/{suffix}"),
    }
}

pub(super) async fn available(
    config: &ApiConfig,
    room_id: Option<&str>,
    asset_id: &str,
) -> Result<bool, ApiError> {
    let result = request_bounded_bytes(
        config,
        Method::GET,
        &api_path(room_id, asset_id, "master.m3u8"),
        None,
        PLAYLIST_TYPE,
        None,
        PLAYLIST_TYPE,
        MAX_PLAYLIST_BYTES,
    )
    .await;
    match result {
        Ok(_) => Ok(true),
        Err(error) if error.status == Some(404) => Ok(false),
        Err(error) => Err(error),
    }
}

fn file_type(suffix: &str) -> Option<(&'static str, usize)> {
    if suffix == "master.m3u8" {
        return Some((PLAYLIST_TYPE, MAX_PLAYLIST_BYTES));
    }
    let (profile, file) = suffix.split_once('/')?;
    if !matches!(profile, "144p" | "240p" | "360p" | "480p" | "720p" | "1080p") {
        return None;
    }
    if file == "index.m3u8" {
        return Some((PLAYLIST_TYPE, MAX_PLAYLIST_BYTES));
    }
    if file == "init.mp4" || segment_name(file, "segment_") {
        return Some(("video/mp4", MAX_SEGMENT_BYTES));
    }
    for track in 0..4 {
        if file == format!("audio_{track}.m3u8") {
            return Some((PLAYLIST_TYPE, MAX_PLAYLIST_BYTES));
        }
        if file == format!("audio_{track}_init.mp4")
            || segment_name(file, &format!("audio_{track}_segment_"))
        {
            return Some(("audio/mp4", MAX_SEGMENT_BYTES));
        }
    }
    None
}

fn segment_name(file: &str, prefix: &str) -> bool {
    file.strip_prefix(prefix)
        .and_then(|value| value.strip_suffix(".m4s"))
        .is_some_and(|index| index.len() == 5 && index.bytes().all(|byte| byte.is_ascii_digit()))
}

pub(super) fn allowed_origin(origin: &str) -> bool {
    matches!(
        origin,
        "http://tauri.localhost" | "https://tauri.localhost" | "tauri://localhost"
    ) || (cfg!(debug_assertions)
        && matches!(origin, "http://127.0.0.1:3402" | "http://localhost:3402"))
}

fn response(status: u16) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header("cache-control", "no-store")
        .body(Vec::new())
        .expect("valid static response")
}

pub(super) async fn serve(
    app: &tauri::AppHandle,
    request: &Request<Vec<u8>>,
    capability: &str,
    suffix: &str,
) -> Response<Vec<u8>> {
    if !valid_capability(capability) {
        return response(404);
    }
    let Some((content_type, limit)) = file_type(suffix) else {
        return response(404);
    };
    let origin = match request.headers().get("origin") {
        Some(value) => match value.to_str() {
            Ok(origin) if allowed_origin(origin) => Some(origin),
            _ => return response(403),
        },
        None => None,
    };
    let state = app.state::<DesktopApiState>();
    let Ok(session) = state.private_playback.session(capability) else {
        return response(404);
    };
    if !session.has_hls {
        return response(404);
    }
    let Some(_guard) = state.private_playback.acquire() else {
        return response(503);
    };
    let Ok(config) = current_config(&state) else {
        return response(403);
    };
    if ensure_active_account(&config, &session.account_id)
        .await
        .is_err()
    {
        return response(403);
    }
    let path = api_path(session.room_id.as_deref(), &session.asset_id, suffix);
    let result = request_bounded_bytes(
        &config,
        Method::GET,
        &path,
        None,
        content_type,
        None,
        content_type,
        limit,
    )
    .await;
    let bytes = match result {
        Ok(bytes) => bytes,
        Err(error) => {
            return response(
                error
                    .status
                    .filter(|s| matches!(s, 401 | 403 | 404))
                    .unwrap_or(502),
            )
        }
    };
    if state.private_playback.session(capability).is_err() {
        return response(403);
    }
    let mut builder = Response::builder()
        .status(200)
        .header("content-type", content_type)
        .header("content-length", bytes.len())
        .header("cache-control", "private, no-store")
        .header("x-content-type-options", "nosniff")
        .header("vary", "Origin");
    if let Some(origin) = origin {
        builder = builder.header("access-control-allow-origin", origin);
    }
    builder.body(bytes).unwrap_or_else(|_| response(500))
}
