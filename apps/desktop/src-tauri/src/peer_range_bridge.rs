use std::{collections::HashMap, sync::Mutex, time::Duration};

use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use tauri::{
    http::{self, Request, Response},
    Emitter, Manager, State,
};
use tokio::sync::oneshot;

use crate::{ApiError, DesktopApiState};

const MAX_RANGE: u64 = 8 * 60 * 1024;
const MAX_PENDING: usize = 8;
const MAX_FILE: u64 = 1024 * 1024 * 1024 * 1024;

struct Session {
    capability: String,
    size: u64,
    mime: String,
}

struct Pending {
    capability: String,
    length: usize,
    sender: oneshot::Sender<Vec<u8>>,
}

#[derive(Default)]
struct Ranges {
    session: Option<Session>,
    pending: HashMap<String, Pending>,
}

#[derive(Default)]
pub(crate) struct PeerRangeState(Mutex<Ranges>);

impl PeerRangeState {
    pub(crate) fn revoke(&self) {
        if let Ok(mut ranges) = self.0.lock() {
            ranges.session = None;
            ranges.pending.clear();
        }
    }
}

fn token() -> String {
    rand::random::<[u8; 32]>()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

fn valid_token(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

fn valid_mime(value: &str) -> bool {
    matches!(
        value,
        "video/mp4" | "video/webm" | "video/ogg" | "video/quicktime" | "video/x-matroska"
    )
}

#[tauri::command(rename_all = "camelCase")]
pub(super) fn desktop_open_peer_range(
    size: u64,
    mime: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if size == 0 || size > MAX_FILE || !valid_mime(&mime) {
        return Err(ApiError::validation("Invalid peer media metadata."));
    }
    let capability = token();
    let mut ranges = state
        .peer_ranges
        .0
        .lock()
        .map_err(|_| ApiError::response())?;
    ranges.pending.clear();
    ranges.session = Some(Session {
        capability: capability.clone(),
        size,
        mime,
    });
    #[cfg(windows)]
    let url = format!("http://watch-peer.localhost/{capability}");
    #[cfg(not(windows))]
    let url = format!("watch-peer://localhost/{capability}");
    Ok(json!({ "capability": capability, "url": url }))
}

#[tauri::command(rename_all = "camelCase")]
pub(super) fn desktop_close_peer_range(
    capability: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    let mut ranges = state
        .peer_ranges
        .0
        .lock()
        .map_err(|_| ApiError::response())?;
    if ranges
        .session
        .as_ref()
        .is_some_and(|s| s.capability == capability)
    {
        ranges.session = None;
        ranges.pending.clear();
    }
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(super) fn desktop_respond_peer_range(
    capability: String,
    request_id: String,
    data: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    if !valid_token(&capability)
        || !valid_token(&request_id)
        || data.len() > (MAX_RANGE as usize + 2) / 3 * 4
    {
        return Err(ApiError::validation("Invalid peer range response."));
    }
    let mut ranges = state
        .peer_ranges
        .0
        .lock()
        .map_err(|_| ApiError::response())?;
    let pending = ranges
        .pending
        .get(&request_id)
        .filter(|p| p.capability == capability)
        .ok_or_else(|| ApiError::validation("Peer range request expired."))?;
    let bytes = STANDARD
        .decode(data)
        .map_err(|_| ApiError::validation("Invalid peer range data."))?;
    if bytes.len() != pending.length {
        return Err(ApiError::validation("Invalid peer range length."));
    }
    let pending = ranges
        .pending
        .remove(&request_id)
        .ok_or_else(ApiError::response)?;
    let _ = pending.sender.send(bytes);
    Ok(())
}

fn failure(status: u16) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header("cache-control", "no-store")
        .body(Vec::new())
        .expect("static response")
}

fn range(request: &Request<Vec<u8>>, size: u64) -> Option<(u64, u64)> {
    let mut headers = request.headers().get_all(http::header::RANGE).iter();
    let Some(header) = headers.next() else {
        return Some((0, (size - 1).min(MAX_RANGE - 1)));
    };
    if headers.next().is_some() {
        return None;
    }
    let (start, end) = header
        .to_str()
        .ok()?
        .strip_prefix("bytes=")?
        .split_once('-')?;
    if !start.bytes().all(|b| b.is_ascii_digit()) || !end.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if start.is_empty() {
        let count: u64 = end.parse().ok()?;
        if count == 0 {
            return None;
        }
        return Some((size.saturating_sub(count.min(MAX_RANGE)), size - 1));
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
    Some((start, end.min(start.saturating_add(MAX_RANGE - 1))))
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
        responder.respond(serve(&app, &request).await);
    });
}

async fn serve(app: &tauri::AppHandle, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let uri = request.uri();
    let origin_ok = matches!(
        (uri.scheme_str(), uri.authority().map(|a| a.as_str())),
        (Some("watch-peer"), Some("localhost"))
            | (Some("http" | "https"), Some("watch-peer.localhost"))
    );
    if request.method() != http::Method::GET
        || !origin_ok
        || uri.query().is_some()
        || !request.body().is_empty()
    {
        return failure(404);
    }
    let Some(capability) = uri.path().strip_prefix('/').filter(|s| valid_token(s)) else {
        return failure(404);
    };
    let state = app.state::<DesktopApiState>();
    let (size, mime, start, end, request_id, receiver) = {
        let Ok(mut ranges) = state.peer_ranges.0.lock() else {
            return failure(500);
        };
        let Some(session) = ranges
            .session
            .as_ref()
            .filter(|s| s.capability == capability)
        else {
            return failure(404);
        };
        let (size, mime) = (session.size, session.mime.clone());
        let Some((start, end)) = range(request, size) else {
            return Response::builder()
                .status(416)
                .header("content-range", format!("bytes */{size}"))
                .header("cache-control", "no-store")
                .body(Vec::new())
                .expect("static response");
        };
        if ranges.pending.len() >= MAX_PENDING {
            return failure(503);
        }
        let request_id = token();
        let (sender, receiver) = oneshot::channel();
        ranges.pending.insert(
            request_id.clone(),
            Pending {
                capability: capability.to_owned(),
                length: (end - start + 1) as usize,
                sender,
            },
        );
        (size, mime, start, end, request_id, receiver)
    };
    let delivered = app.emit_to("main", "desktop-peer-range-request", json!({
        "capability": capability, "requestId": request_id, "start": start, "length": end - start + 1
    })).is_ok();
    let result = if delivered {
        tokio::time::timeout(Duration::from_secs(15), receiver)
            .await
            .ok()
            .and_then(Result::ok)
    } else {
        None
    };
    let Ok(mut ranges) = state.peer_ranges.0.lock() else {
        return failure(500);
    };
    ranges.pending.remove(&request_id);
    if !ranges
        .session
        .as_ref()
        .is_some_and(|s| s.capability == capability)
    {
        return failure(403);
    }
    let Some(bytes) = result else {
        return failure(502);
    };
    let length = bytes.len();
    Response::builder()
        .status(http::StatusCode::PARTIAL_CONTENT)
        .header("content-type", mime)
        .header("content-length", length)
        .header("content-range", format!("bytes {start}-{end}/{size}"))
        .header("accept-ranges", "bytes")
        .header("cache-control", "private, no-store")
        .header("x-content-type-options", "nosniff")
        .body(bytes)
        .unwrap_or_else(|_| failure(500))
}
