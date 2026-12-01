use std::{
    sync::{Arc, Mutex},
    time::Duration,
};

use reqwest::{cookie::Jar, redirect::Policy, Client, Method, StatusCode, Url};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::State;

mod account;
mod notifications;
mod password_recovery;
mod personal_watchlist;
mod playback;
mod room_access;
mod room_activity;
mod room_capacity;
mod room_chat;
mod room_favorites;
mod room_invite_management;
mod room_invites;
mod room_members;
mod room_metadata;
mod room_ownership;
mod room_password;
mod room_targeted_invitations;
mod rooms;
mod social;
mod system_tray;
mod validation;
mod watch_history;
mod watchlist;

use validation::validate_api_origin;
pub(crate) use validation::{
    valid_utc_timestamp, validate_media_title, validate_media_url, validate_text,
};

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
        .setup(|app| {
            system_tray::install(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            desktop_runtime_info,
            desktop_set_api_url,
            desktop_check_api,
            account::desktop_login,
            account::desktop_register,
            password_recovery::desktop_request_password_reset,
            account::desktop_update_profile,
            account::desktop_me,
            account::desktop_get_settings,
            account::desktop_update_settings,
            account::desktop_update_data_saver_mode,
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
            notifications::desktop_list_notifications,
            notifications::desktop_mark_notification_read,
            notifications::desktop_mark_all_notifications_read,
            notifications::desktop_get_notification_preferences,
            notifications::desktop_update_notification_preferences,
            watch_history::desktop_list_watch_history,
            watch_history::desktop_record_watch_history,
            watch_history::desktop_remove_watch_history_item,
            watch_history::desktop_clear_watch_history,
            playback::desktop_get_playback,
            playback::desktop_get_queue,
            playback::desktop_control_playback,
            playback::desktop_add_queue_item,
            playback::desktop_remove_queue_item,
            playback::desktop_next_queue_item,
            room_chat::desktop_room_messages,
            room_chat::desktop_post_room_message,
            room_activity::desktop_list_room_activity,
            room_access::desktop_set_room_locked,
            room_capacity::desktop_set_room_capacity,
            room_favorites::desktop_set_room_favorite,
            room_ownership::desktop_transfer_room_ownership,
            social::friends::desktop_list_friends,
            social::friends::desktop_send_friend_request,
            social::friends::desktop_accept_friend_request,
            social::friends::desktop_remove_friend_request,
            social::friends::desktop_remove_friend,
            social::blocks::desktop_list_blocks,
            social::blocks::desktop_create_block,
            social::blocks::desktop_remove_block,
            social::direct_messages::desktop_list_direct_conversations,
            social::direct_messages::desktop_open_direct_conversation,
            social::direct_messages::desktop_direct_message_page,
            social::direct_messages::desktop_post_direct_message,
            room_invites::desktop_create_invite,
            room_invites::desktop_join_invite,
            room_invite_management::desktop_list_active_room_invites,
            room_invite_management::desktop_revoke_room_invite,
            room_metadata::desktop_update_room_metadata,
            room_password::desktop_set_room_password,
            room_targeted_invitations::desktop_list_room_invitations,
            room_targeted_invitations::desktop_accept_room_invitation,
            room_targeted_invitations::desktop_decline_room_invitation,
            rooms::desktop_leave_room,
            room_members::desktop_remove_room_member,
        ])
        .run(tauri::generate_context!())
        .expect("failed to run the Watch desktop client");
}
