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
const EVENT_STREAM_TIMEOUT: Duration = Duration::from_secs(16 * 60);
const MEDIA_PART_REQUEST_TIMEOUT: Duration = Duration::from_secs(120);
const MEDIA_DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(12 * 60 * 60);

#[derive(Clone)]
pub(crate) struct ApiConfig {
    base_url: Url,
    client: Client,
}

#[derive(Default)]
pub(crate) struct DesktopApiState {
    config: Mutex<Option<ApiConfig>>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ApiError {
    code: &'static str,
    message: &'static str,
    pub(crate) status: Option<u16>,
}

impl ApiError {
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

    // Replacing the client also drops its in-memory cookie jar and any prior session.
    *config = Some(ApiConfig { base_url, client });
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
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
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

pub(crate) async fn request_media_upload_part(
    config: &ApiConfig,
    path: &str,
    bytes: Vec<u8>,
    sha256: &str,
) -> Result<Value, ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .request(Method::PUT, url)
        .timeout(MEDIA_PART_REQUEST_TIMEOUT)
        .header(reqwest::header::ACCEPT, "application/json")
        .header(reqwest::header::CONTENT_TYPE, "application/octet-stream")
        .header("X-Part-SHA256", sha256)
        .body(bytes)
        .send()
        .await
        .map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    read_json_bounded(response, MAX_RESPONSE_BYTES).await
}

pub(crate) async fn request_media_download(
    config: &ApiConfig,
    path: &str,
) -> Result<reqwest::Response, ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .get(url)
        .timeout(MEDIA_DOWNLOAD_TIMEOUT)
        .header(reqwest::header::ACCEPT, "application/octet-stream")
        .send()
        .await
        .map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    Ok(response)
}

pub(crate) async fn request_bounded_bytes(
    config: &ApiConfig,
    method: Method,
    path: &str,
    request_content_type: Option<&str>,
    accept: &str,
    body: Option<Vec<u8>>,
    expected_response_content_type: &str,
    max_response_bytes: usize,
) -> Result<Vec<u8>, ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let mut request = config
        .client
        .request(method, url)
        .timeout(REQUEST_TIMEOUT)
        .header(reqwest::header::ACCEPT, accept);
    if let Some(content_type) = request_content_type {
        request = request.header(reqwest::header::CONTENT_TYPE, content_type);
    }
    if let Some(body) = body {
        request = request.body(body);
    }

    let response = request.send().await.map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    let response_content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(';').next())
        .map(str::trim);
    if response_content_type != Some(expected_response_content_type) {
        return Err(ApiError::response());
    }
    read_bytes_bounded(response, max_response_bytes).await
}

pub(crate) async fn request_empty(
    config: &ApiConfig,
    method: Method,
    path: &str,
) -> Result<(), ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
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
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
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
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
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

pub(crate) async fn request_account_deletion(
    config: &ApiConfig,
    body: Value,
) -> Result<(), ApiError> {
    let url = config
        .base_url
        .join("auth/account")
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .request(Method::DELETE, url)
        .header(reqwest::header::ACCEPT, "application/json")
        .json(&body)
        .send()
        .await
        .map_err(map_request_error)?;
    if response.status() == StatusCode::NO_CONTENT {
        return Ok(());
    }
    let status = response.status();
    if status == StatusCode::CONFLICT {
        let code = read_json_bounded(response, MAX_RESPONSE_BYTES)
            .await
            .ok()
            .and_then(|value| value.get("code").and_then(Value::as_str).map(str::to_owned));
        return Err(match code.as_deref() {
            Some("ROOMS_REQUIRE_TRANSFER") => ApiError::rooms_require_transfer(),
            Some("ROOM_MEMBERSHIP_CHANGED") => ApiError::room_membership_changed(),
            _ => ApiError::http(status),
        });
    }
    if !status.is_success() {
        return Err(ApiError::http(status));
    }
    Err(ApiError::response())
}

pub(crate) async fn open_event_stream(
    config: &ApiConfig,
    path: &str,
) -> Result<reqwest::Response, ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .get(url)
        .header(reqwest::header::ACCEPT, "text/event-stream")
        .timeout(EVENT_STREAM_TIMEOUT)
        .send()
        .await
        .map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    let is_event_stream = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| value.starts_with("text/event-stream"));
    if !is_event_stream {
        return Err(ApiError::response());
    }
    Ok(response)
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
