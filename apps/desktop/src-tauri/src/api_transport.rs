mod account_deletion;
mod attachments;
mod events;
mod media;
mod shared_browser;
mod versioned_url;

pub(crate) use account_deletion::request_account_deletion;
pub(crate) use attachments::{
    request_message_attachment_delete, request_message_attachment_download,
    request_message_attachment_upload, MessageAttachmentDownloadResponse,
};
pub(crate) use events::open_event_stream;
pub(crate) use shared_browser::{request_shared_browser_grant, SharedBrowserGrant};
pub(crate) use media::{
    request_bounded_bytes, request_media_download, request_media_upload_part,
    request_playback_range, request_room_playback_info, request_room_playback_range,
};

use std::{
    sync::{Arc, Mutex},
    time::Duration,
};

use reqwest::{cookie::Jar, redirect::Policy, Client, Method, StatusCode, Url};
use serde::Serialize;
use serde_json::Value;

const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(4);
pub(crate) const MAX_RESPONSE_BYTES: usize = 1_048_576;

#[derive(Clone)]
pub(crate) struct ApiConfig {
    base_url: Url,
    client: Client,
    identity: Arc<()>,
}

#[derive(Default)]
pub(crate) struct DesktopApiState {
    config: Mutex<Option<ApiConfig>>,
    pub(crate) private_playback: crate::private_playback::PrivatePlaybackState,
    pub(crate) shared_browser_bridge: crate::shared_browser_bridge::BridgeState,
    pub(crate) peer_ranges: crate::peer_range_bridge::PeerRangeState,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ApiError {
    code: &'static str,
    message: &'static str,
    pub(crate) status: Option<u16>,
}

impl ApiError {
    pub(crate) fn is_transient_request(&self) -> bool {
        matches!(self.code, "network_error" | "request_timeout")
            || matches!(self.status, Some(502..=504))
    }

    fn configuration_required() -> Self {
        Self {
            code: "api_not_configured",
            message: "Set the API origin before making a request.",
            status: None,
        }
    }

    pub(crate) fn invalid_url() -> Self {
        Self {
            code: "invalid_api_origin",
            message: "Use an HTTPS API origin without credentials, path, query, or fragment.",
            status: None,
        }
    }

    pub(crate) fn validation(message: &'static str) -> Self {
        Self {
            code: "invalid_argument",
            message,
            status: None,
        }
    }

    pub(crate) fn room_password_invalid() -> Self {
        Self {
            code: "ROOM_PASSWORD_INVALID",
            message: "Room password is required or incorrect.",
            status: Some(StatusCode::FORBIDDEN.as_u16()),
        }
    }

    fn network() -> Self {
        Self {
            code: "network_error",
            message: "The API could not be reached.",
            status: None,
        }
    }

    fn timeout() -> Self {
        Self {
            code: "request_timeout",
            message: "The API request timed out.",
            status: None,
        }
    }

    pub(crate) fn response() -> Self {
        Self {
            code: "invalid_api_response",
            message: "The API returned an invalid or oversized response.",
            status: None,
        }
    }

    pub(crate) fn media_download_failed() -> Self {
        Self {
            code: "media_download_failed",
            message: "The video could not be saved to your Downloads folder.",
            status: None,
        }
    }

    pub(crate) fn media_download_cancelled() -> Self {
        Self {
            code: "media_download_cancelled",
            message: "The video download was cancelled.",
            status: None,
        }
    }

    pub(crate) fn rooms_require_transfer() -> Self {
        Self {
            code: "ROOMS_REQUIRE_TRANSFER",
            message: "Transfer ownership of every room you own before deleting your account.",
            status: Some(StatusCode::CONFLICT.as_u16()),
        }
    }

    pub(crate) fn room_membership_changed() -> Self {
        Self {
            code: "ROOM_MEMBERSHIP_CHANGED",
            message: "Room membership changed during deletion. Retry after room activity settles.",
            status: Some(StatusCode::CONFLICT.as_u16()),
        }
    }

    pub(crate) fn external_open() -> Self {
        Self {
            code: "external_open_failed",
            message: "The default browser could not be opened.",
            status: None,
        }
    }

    fn internal() -> Self {
        Self {
            code: "desktop_api_error",
            message: "The desktop API client could not complete the request.",
            status: None,
        }
    }

    fn http(status: StatusCode) -> Self {
        let code = match status {
            StatusCode::BAD_REQUEST => "bad_request",
            StatusCode::UNAUTHORIZED => "unauthorized",
            StatusCode::FORBIDDEN => "forbidden",
            StatusCode::NOT_FOUND => "not_found",
            StatusCode::CONFLICT => "conflict",
            StatusCode::TOO_MANY_REQUESTS => "rate_limited",
            _ if status.is_server_error() => "api_unavailable",
            _ => "api_error",
        };
        let message = match status {
            StatusCode::BAD_REQUEST => "The API did not accept the request.",
            StatusCode::UNAUTHORIZED => "The account session or credentials were not accepted.",
            StatusCode::FORBIDDEN => "The API rejected this action.",
            StatusCode::NOT_FOUND => "The requested account, room, or invite was not found.",
            StatusCode::CONFLICT => "This action conflicts with current account or room limits.",
            StatusCode::TOO_MANY_REQUESTS => "Too many requests. Try again later.",
            _ if status.is_server_error() => "The API is temporarily unavailable.",
            _ => "The API could not complete the request.",
        };
        Self {
            code,
            message,
            status: Some(status.as_u16()),
        }
    }

    pub(crate) fn username_unavailable() -> Self {
        Self {
            code: "username_unavailable",
            message: "That username is unavailable.",
            status: Some(StatusCode::CONFLICT.as_u16()),
        }
    }
}

pub(crate) fn configure_api(state: &DesktopApiState, base_url: Url) -> Result<String, ApiError> {
    let display_origin = base_url.as_str().trim_end_matches('/').to_owned();
    let mut config = state.config.lock().map_err(|_| ApiError::internal())?;
    if config
        .as_ref()
        .is_some_and(|current| current.base_url == base_url)
    {
        return Ok(display_origin);
    }

    let jar = Arc::new(Jar::default());
    let client = Client::builder()
        .cookie_provider(jar)
        .redirect(Policy::none())
        .connect_timeout(CONNECT_TIMEOUT)
        .timeout(REQUEST_TIMEOUT)
        .build()
        .map_err(|_| ApiError::internal())?;

    state.private_playback.revoke();
    state.peer_ranges.revoke();
    state.shared_browser_bridge.revoke();
    // Replacing the client also drops its in-memory cookie jar and any prior session.
    *config = Some(ApiConfig {
        base_url,
        client,
        identity: Arc::new(()),
    });
    Ok(display_origin)
}
pub(crate) fn current_config(state: &DesktopApiState) -> Result<ApiConfig, ApiError> {
    state
        .config
        .lock()
        .map_err(|_| ApiError::internal())?
        .clone()
        .ok_or_else(ApiError::configuration_required)
}

pub(crate) fn ensure_current_config(
    state: &DesktopApiState,
    expected: &ApiConfig,
) -> Result<(), ApiError> {
    let current = current_config(state)?;
    if !Arc::ptr_eq(&current.identity, &expected.identity) {
        return Err(ApiError::validation(
            "The API connection changed. Refresh your media library and try again.",
        ));
    }
    Ok(())
}

pub(crate) async fn request_json(
    config: &ApiConfig,
    method: Method,
    path: &str,
    body: Option<Value>,
) -> Result<Value, ApiError> {
    request_json_with_limits(
        config,
        method,
        path,
        body,
        MAX_RESPONSE_BYTES,
        REQUEST_TIMEOUT,
    )
    .await
}

pub(crate) async fn request_json_with_limits(
    config: &ApiConfig,
    method: Method,
    path: &str,
    body: Option<Value>,
    max_response_bytes: usize,
    request_timeout: Duration,
) -> Result<Value, ApiError> {
    let url = config.api_url(path)?;
    let mut request = config
        .client
        .request(method, url)
        .timeout(request_timeout)
        .header(reqwest::header::ACCEPT, "application/json");
    if let Some(body) = body {
        request = request.json(&body);
    }

    let response = request.send().await.map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    if response.status() == StatusCode::NO_CONTENT {
        return Ok(Value::Null);
    }
    read_json_bounded(response, max_response_bytes).await
}

pub(crate) async fn request_empty(
    config: &ApiConfig,
    method: Method,
    path: &str,
) -> Result<(), ApiError> {
    let url = config.api_url(path)?;
    let response = config
        .client
        .request(method, url)
        .header(reqwest::header::ACCEPT, "application/json")
        .send()
        .await
        .map_err(map_request_error)?;
    if response.status().is_success() {
        Ok(())
    } else {
        Err(ApiError::http(response.status()))
    }
}

pub(crate) async fn request_no_content(
    config: &ApiConfig,
    method: Method,
    path: &str,
) -> Result<(), ApiError> {
    let url = config.api_url(path)?;
    let response = config
        .client
        .request(method, url)
        .header(reqwest::header::ACCEPT, "application/json")
        .send()
        .await
        .map_err(map_request_error)?;
    if response.status() == StatusCode::NO_CONTENT {
        Ok(())
    } else if !response.status().is_success() {
        Err(ApiError::http(response.status()))
    } else {
        Err(ApiError::response())
    }
}

pub(crate) async fn request_no_content_json(
    config: &ApiConfig,
    method: Method,
    path: &str,
    body: Value,
) -> Result<(), ApiError> {
    let url = config.api_url(path)?;
    let response = config
        .client
        .request(method, url)
        .header(reqwest::header::ACCEPT, "application/json")
        .json(&body)
        .send()
        .await
        .map_err(map_request_error)?;
    if response.status() == StatusCode::NO_CONTENT {
        Ok(())
    } else if !response.status().is_success() {
        Err(ApiError::http(response.status()))
    } else {
        Err(ApiError::response())
    }
}

async fn read_json_bounded(
    mut response: reqwest::Response,
    max_response_bytes: usize,
) -> Result<Value, ApiError> {
    if response
        .content_length()
        .is_some_and(|length| length > max_response_bytes as u64)
    {
        return Err(ApiError::response());
    }

    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(map_request_error)? {
        if bytes.len().saturating_add(chunk.len()) > max_response_bytes {
            return Err(ApiError::response());
        }
        bytes.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&bytes).map_err(|_| ApiError::response())
}

async fn read_bytes_bounded(
    mut response: reqwest::Response,
    max_response_bytes: usize,
) -> Result<Vec<u8>, ApiError> {
    if response
        .content_length()
        .is_some_and(|length| length > max_response_bytes as u64)
    {
        return Err(ApiError::response());
    }

    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(map_request_error)? {
        if bytes.len().saturating_add(chunk.len()) > max_response_bytes {
            return Err(ApiError::response());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

fn map_request_error(error: reqwest::Error) -> ApiError {
    if error.is_timeout() {
        ApiError::timeout()
    } else if error.is_connect() {
        ApiError::network()
    } else {
        ApiError::response()
    }
}
