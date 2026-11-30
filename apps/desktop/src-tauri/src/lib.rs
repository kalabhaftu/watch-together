use std::{
    sync::{Arc, Mutex},
    time::Duration,
};

use reqwest::{cookie::Jar, redirect::Policy, Client, Method, StatusCode, Url};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::State;

mod account;
mod personal_watchlist;
mod playback;
mod rooms;
mod social;
mod watchlist;

const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(4);
const MAX_RESPONSE_BYTES: usize = 1_048_576;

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
    status: Option<u16>,
}

impl ApiError {
    fn configuration_required() -> Self {
        Self {
            code: "api_not_configured",
            message: "Set the API origin before making a request.",
            status: None,
        }
    }

    fn invalid_url() -> Self {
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

    fn username_unavailable() -> Self {
        Self {
            code: "username_unavailable",
            message: "That username is unavailable.",
            status: Some(StatusCode::CONFLICT.as_u16()),
        }
    }
}

#[tauri::command(rename_all = "camelCase")]
fn desktop_runtime_info(app: tauri::AppHandle) -> String {
    format!(
        "Version {} · {} / {}",
        app.package_info().version,
        std::env::consts::OS,
        std::env::consts::ARCH,
    )
}

#[tauri::command(rename_all = "camelCase")]
fn desktop_set_api_url(
    base_url: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let base_url = validate_api_origin(&base_url)?;
    let display_origin = base_url.as_str().trim_end_matches('/').to_owned();
    let mut config = state.config.lock().map_err(|_| ApiError::internal())?;
    if config
        .as_ref()
        .is_some_and(|current| current.base_url == base_url)
    {
        return Ok(json!({ "baseUrl": display_origin }));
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
    Ok(json!({ "baseUrl": display_origin }))
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_check_api(state: State<'_, DesktopApiState>) -> Result<Value, ApiError> {
    let config = current_config(&state)?;
    request_json(&config, Method::GET, "health/live", None).await?;

    let ready = match request_json(&config, Method::GET, "health/ready", None).await {
        Ok(_) => true,
        Err(error) if error.status == Some(StatusCode::SERVICE_UNAVAILABLE.as_u16()) => false,
        Err(error) => return Err(error),
    };

    Ok(json!({ "live": true, "ready": ready }))
}

fn validate_api_origin(value: &str) -> Result<Url, ApiError> {
    if value.len() > 2_048 || value.trim() != value {
        return Err(ApiError::invalid_url());
    }
    let url = Url::parse(value).map_err(|_| ApiError::invalid_url())?;
    let after_scheme = value
        .split_once("://")
        .map(|(_, rest)| rest)
        .ok_or_else(ApiError::invalid_url)?;
    let suffix_start = after_scheme
        .find(|character| matches!(character, '/' | '?' | '#'))
        .unwrap_or(after_scheme.len());
    let raw_suffix = &after_scheme[suffix_start..];
    let is_local_http = cfg!(debug_assertions)
        && url.scheme() == "http"
        && matches!(
            url.host_str(),
            Some("localhost" | "127.0.0.1" | "::1" | "[::1]")
        );
    if (url.scheme() != "https" && !is_local_http)
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || !(raw_suffix.is_empty() || raw_suffix == "/")
        || url.path() != "/"
    {
        return Err(ApiError::invalid_url());
    }
    Ok(url)
}

pub(crate) fn validate_text(
    value: &str,
    minimum: usize,
    maximum: usize,
    message: &'static str,
) -> Result<(), ApiError> {
    if value.len() < minimum || value.len() > maximum {
        return Err(ApiError::validation(message));
    }
    Ok(())
}

pub(crate) fn validate_media_url(value: &str) -> Result<String, ApiError> {
    if value.is_empty() || value.len() > 2_048 || value.chars().any(char::is_control) {
        return Err(ApiError::validation("Media URL must be a valid HTTPS URL."));
    }
    let url = Url::parse(value)
        .map_err(|_| ApiError::validation("Media URL must be a valid HTTPS URL."))?;
    let local_http = cfg!(debug_assertions)
        && url.scheme() == "http"
        && matches!(
            url.host_str(),
            Some("localhost" | "127.0.0.1" | "::1" | "[::1]")
        );
    if (url.scheme() != "https" && !local_http)
        || url.host_str().is_none_or(str::is_empty)
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err(ApiError::validation(
            "Media URL must use HTTPS and cannot include credentials.",
        ));
    }
    Ok(url.to_string())
}

pub(crate) fn validate_media_title(value: &str) -> Result<(), ApiError> {
    if value.trim().is_empty()
        || value.chars().count() > 120
        || value.len() > 480
        || value.chars().any(char::is_control)
    {
        return Err(ApiError::validation("Title must be 1 to 120 characters."));
    }
    Ok(())
}

pub(crate) fn valid_utc_timestamp(value: &str) -> bool {
    (20..=40).contains(&value.len()) && value.contains('T') && value.ends_with('Z')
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
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let mut request = config
        .client
        .request(method, url)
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
    read_json_bounded(response).await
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

async fn read_json_bounded(mut response: reqwest::Response) -> Result<Value, ApiError> {
    if response
        .content_length()
        .is_some_and(|length| length > MAX_RESPONSE_BYTES as u64)
    {
        return Err(ApiError::response());
    }

    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(map_request_error)? {
        if bytes.len().saturating_add(chunk.len()) > MAX_RESPONSE_BYTES {
            return Err(ApiError::response());
        }
        bytes.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&bytes).map_err(|_| ApiError::response())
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

pub fn run() {
    tauri::Builder::default()
        .manage(DesktopApiState::default())
        .invoke_handler(tauri::generate_handler![
            desktop_runtime_info,
            desktop_set_api_url,
            desktop_check_api,
            account::desktop_login,
            account::desktop_register,
            account::desktop_update_profile,
            account::desktop_me,
            account::desktop_get_settings,
            account::desktop_update_settings,
            account::desktop_update_custom_status,
            account::desktop_logout,
            rooms::desktop_list_rooms,
            rooms::desktop_create_room,
            rooms::desktop_room_detail,
            watchlist::desktop_list_watchlist,
            watchlist::desktop_add_watchlist_item,
            watchlist::desktop_remove_watchlist_item,
            personal_watchlist::desktop_list_personal_watchlist,
            personal_watchlist::desktop_add_personal_watchlist_item,
            personal_watchlist::desktop_remove_personal_watchlist_item,
            personal_watchlist::desktop_open_personal_watchlist_url,
            playback::desktop_get_playback,
            playback::desktop_get_queue,
            playback::desktop_control_playback,
            playback::desktop_add_queue_item,
            playback::desktop_remove_queue_item,
            playback::desktop_next_queue_item,
            rooms::desktop_room_messages,
            rooms::desktop_post_room_message,
            social::friends::desktop_list_friends,
            social::blocks::desktop_list_blocks,
            social::blocks::desktop_create_block,
            social::blocks::desktop_remove_block,
            social::direct_messages::desktop_list_direct_conversations,
            social::direct_messages::desktop_open_direct_conversation,
            social::direct_messages::desktop_direct_message_page,
            social::direct_messages::desktop_post_direct_message,
            rooms::desktop_create_invite,
            rooms::desktop_join_invite,
            rooms::desktop_leave_room,
        ])
        .run(tauri::generate_context!())
        .expect("failed to run the Watch desktop client");
}
