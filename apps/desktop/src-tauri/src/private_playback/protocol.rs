use super::session::valid_capability;
use crate::media_library_download::ensure_active_account;
use crate::{current_config, request_playback_range, request_room_playback_range, DesktopApiState};
use tauri::{
    http::{self, Request, Response},
    Manager,
};

const RANGE_BYTES: u64 = 2 * 1024 * 1024;

fn valid_request(request: &Request<Vec<u8>>) -> bool {
    let uri = request.uri();
    let origin_ok = matches!(
        (uri.scheme_str(), uri.authority().map(|a| a.as_str())),
        (Some("watch-private"), Some("localhost"))
            | (Some("http" | "https"), Some("watch-private.localhost"))
    );
    request.method() == http::Method::GET
        && origin_ok
        && uri.query().is_none()
        && request.body().is_empty()
}

fn capability_from_request(request: &Request<Vec<u8>>) -> Option<&str> {
    request
        .uri()
        .path()
        .strip_prefix('/')
        .filter(|value| valid_capability(value))
}

fn range_for_request(request: &Request<Vec<u8>>, size: u64) -> Option<(u64, u64)> {
    if size == 0 {
        return None;
    }
    let Some(header) = request.headers().get(http::header::RANGE) else {
        return Some((0, (size - 1).min(RANGE_BYTES - 1)));
    };
    if request
        .headers()
        .get_all(http::header::RANGE)
        .iter()
        .count()
        != 1
    {
        return None;
    }
    let range = header.to_str().ok()?.strip_prefix("bytes=")?;
    let (start, end) = range.split_once('-')?;
    if !start.bytes().all(|b| b.is_ascii_digit()) || !end.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if start.is_empty() {
        let count: u64 = end.parse().ok()?;
        if count == 0 {
            return None;
        }
        let start = size.saturating_sub(count.min(RANGE_BYTES));
        return Some((start, size - 1));
    }
    let start: u64 = start.parse().ok()?;
    if start >= size {
        return None;
    }
    let end = if end.is_empty() {
        size - 1
    } else {
        end.parse::<u64>().ok()?.min(size - 1)
    };
    if end < start {
        return None;
    }
    Some((start, end.min(start.saturating_add(RANGE_BYTES - 1))))
}

fn failure(status: u16) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header("cache-control", "no-store")
        .body(Vec::new())
        .expect("valid static response")
}

pub(crate) fn handle_protocol(
    app: tauri::AppHandle,
    allowed_webview: bool,
    request: Request<Vec<u8>>,
    responder: tauri::UriSchemeResponder,
) {
    if !allowed_webview {
        responder.respond(failure(404));
        return;
    }
    tauri::async_runtime::spawn(async move {
        let response = serve(&app, &request).await;
        responder.respond(response);
    });
}

async fn serve(app: &tauri::AppHandle, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    if !valid_request(request) {
        return failure(404);
    }

    if let Some((capability, suffix)) = request
        .uri()
        .path()
        .strip_prefix('/')
        .and_then(|path| path.split_once("/hls/"))
    {
        let state = app.state::<DesktopApiState>();
        if state
            .private_playback
            .session(capability)
            .is_ok_and(|s| s.is_room_relay)
        {
            return super::relay::serve(app, request, capability, suffix).await;
        }
        return super::hls::serve(app, request, capability, suffix).await;
    }
    let Some(capability) = capability_from_request(request) else {
        return failure(404);
    };
    let state = app.state::<DesktopApiState>();
    let Ok(session) = state.private_playback.session(capability) else {
        return failure(404);
    };
    let Some(content_type) = session.content_type else {
        return failure(404);
    };
    let Some((start, end)) = range_for_request(request, session.size) else {
        return Response::builder()
            .status(416)
            .header("content-range", format!("bytes */{}", session.size))
            .header("cache-control", "no-store")
            .body(Vec::new())
            .expect("valid range response");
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
    let result = match &session.room_id {
        Some(room_id) => {
            request_room_playback_range(
                &config,
                room_id,
                &session.asset_id,
                content_type,
                start,
                end,
                session.size,
            )
            .await
        }
        None => {
            request_playback_range(
                &config,
                &session.asset_id,
                content_type,
                start,
                end,
                session.size,
            )
            .await
        }
    };
    let Ok(bytes) = result else {
        return failure(502);
    };
    if state.private_playback.session(capability).is_err() {
        return failure(403);
    }
    Response::builder()
        .status(206)
        .header("content-type", content_type)
        .header("content-length", bytes.len())
        .header(
            "content-range",
            format!("bytes {start}-{end}/{}", session.size),
        )
        .header("accept-ranges", "bytes")
        .header("cache-control", "private, no-store")
        .header("x-content-type-options", "nosniff")
        .body(bytes)
        .unwrap_or_else(|_| failure(500))
}
