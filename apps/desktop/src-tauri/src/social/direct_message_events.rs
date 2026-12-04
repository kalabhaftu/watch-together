use std::sync::{Arc, Mutex};

use serde_json::{json, Value};
use tauri::{async_runtime::JoinHandle, AppHandle, Emitter, State};

use crate::api_transport::{open_event_stream, ApiConfig};
use crate::sse::BoundedSseParser;
use crate::{current_config, ApiError, DesktopApiState};

#[derive(Default)]
pub(crate) struct DirectMessageEventsRuntime {
    current: Arc<Mutex<EventsStreamState>>,
}

#[derive(Default)]
struct EventsStreamState {
    generation: u64,
    account_id: Option<String>,
    stream_id: Option<String>,
    task: Option<JoinHandle<()>>,
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_start_direct_message_events_stream(
    account_id: String,
    stream_id: String,
    app: AppHandle,
    state: State<'_, DesktopApiState>,
    runtime: State<'_, DirectMessageEventsRuntime>,
) -> Result<(), ApiError> {
    validate_direct_message_id(&account_id)?;
    validate_direct_message_id(&stream_id)?;
    let config = current_config(&state)?;
    let generation = runtime.begin(&account_id, &stream_id);
    let current = Arc::clone(&runtime.current);
    let stream_account_id = account_id.clone();
    let stream_stream_id = stream_id.clone();
    let task = tauri::async_runtime::spawn(run_events_stream(
        config,
        stream_account_id,
        stream_stream_id,
        generation,
        app,
        current,
    ));
    runtime.set_task(&account_id, &stream_id, generation, task);
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) fn desktop_stop_direct_message_events_stream(
    account_id: String,
    stream_id: String,
    runtime: State<'_, DirectMessageEventsRuntime>,
) -> Result<(), ApiError> {
    validate_direct_message_id(&account_id)?;
    validate_direct_message_id(&stream_id)?;
    runtime.stop(&account_id, &stream_id);
    Ok(())
}

impl DirectMessageEventsRuntime {
    fn begin(&self, account_id: &str, stream_id: &str) -> u64 {
        let mut state = self
            .current
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        state.generation = state.generation.wrapping_add(1);
        if let Some(task) = state.task.take() {
            task.abort();
        }
        state.account_id = Some(account_id.to_owned());
        state.stream_id = Some(stream_id.to_owned());
        state.generation
    }

    fn set_task(&self, account_id: &str, stream_id: &str, generation: u64, task: JoinHandle<()>) {
        let mut state = self
            .current
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if state.generation == generation
            && state.account_id.as_deref() == Some(account_id)
            && state.stream_id.as_deref() == Some(stream_id)
        {
            state.task = Some(task);
        } else {
            task.abort();
        }
    }

    fn clear_if_current(
        current: &Mutex<EventsStreamState>,
        account_id: &str,
        stream_id: &str,
        generation: u64,
    ) {
        let mut state = current.lock().unwrap_or_else(|error| error.into_inner());
        if state.generation == generation
            && state.account_id.as_deref() == Some(account_id)
            && state.stream_id.as_deref() == Some(stream_id)
        {
            state.generation = state.generation.wrapping_add(1);
            state.account_id = None;
            state.stream_id = None;
            state.task = None;
        }
    }

    fn stop(&self, account_id: &str, stream_id: &str) {
        let mut state = self
            .current
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if state.account_id.as_deref() != Some(account_id)
            || state.stream_id.as_deref() != Some(stream_id)
        {
            return;
        }
        state.generation = state.generation.wrapping_add(1);
        state.account_id = None;
        state.stream_id = None;
        if let Some(task) = state.task.take() {
            task.abort();
        }
    }
}

fn is_current(
    current: &Mutex<EventsStreamState>,
    account_id: &str,
    stream_id: &str,
    generation: u64,
) -> bool {
    let state = current.lock().unwrap_or_else(|error| error.into_inner());
    state.generation == generation
        && state.account_id.as_deref() == Some(account_id)
        && state.stream_id.as_deref() == Some(stream_id)
}

async fn run_events_stream(
    config: ApiConfig,
    account_id: String,
    stream_id: String,
    generation: u64,
    app: AppHandle,
    current: Arc<Mutex<EventsStreamState>>,
) {
    let mut response = match open_event_stream(&config, "direct-messages/events").await {
        Ok(response) => response,
        Err(error) => {
            if is_current(&current, &account_id, &stream_id, generation) {
                let event = if matches!(error.status, Some(401 | 403)) {
                    "desktop-direct-message-events-revoked"
                } else {
                    "desktop-direct-message-events-disconnected"
                };
                let payload = match error.status {
                    Some(status) if event == "desktop-direct-message-events-disconnected" => {
                        json!({ "accountId": account_id, "streamId": stream_id, "status": status })
                    }
                    _ => json!({ "accountId": account_id, "streamId": stream_id }),
                };
                let _ = app.emit(event, payload);
            }
            DirectMessageEventsRuntime::clear_if_current(
                &current,
                &account_id,
                &stream_id,
                generation,
            );
            return;
        }
    };

    if is_current(&current, &account_id, &stream_id, generation) {
        let _ = app.emit(
            "desktop-direct-message-events-connected",
            json!({ "accountId": account_id, "streamId": stream_id }),
        );
    }

    let mut parser = BoundedSseParser::default();
    let mut access_revoked = false;
    loop {
        let chunk = match response.chunk().await {
            Ok(Some(chunk)) => chunk,
            Ok(None) | Err(_) => break,
        };
        let frames = match parser.push(&chunk) {
            Ok(frames) => frames,
            Err(()) => break,
        };
        for frame in frames {
            match frame.event.as_str() {
                "messages-changed" => {
                    if let Ok(value) = serde_json::from_str::<Value>(&frame.data) {
                        if let Ok(conversation_id) = validate_messages_changed(&value) {
                            if is_current(&current, &account_id, &stream_id, generation) {
                                let _ = app.emit(
                                    "desktop-direct-message-messages-changed",
                                    json!({
                                        "accountId": account_id,
                                        "streamId": stream_id,
                                        "conversationId": conversation_id,
                                    }),
                                );
                            }
                        }
                    }
                }
                "read-position-changed" => {
                    if let Ok(value) = serde_json::from_str::<Value>(&frame.data) {
                        if let Ok(conversation_id) = validate_messages_changed(&value) {
                            if is_current(&current, &account_id, &stream_id, generation) {
                                let _ = app.emit(
                                    "desktop-direct-message-read-position-changed",
                                    json!({
                                        "accountId": account_id,
                                        "streamId": stream_id,
                                        "conversationId": conversation_id,
                                    }),
                                );
                            }
                        }
                    }
                }
                "access-revoked" => {
                    if is_current(&current, &account_id, &stream_id, generation) {
                        let _ = app.emit(
                            "desktop-direct-message-events-revoked",
                            json!({ "accountId": account_id, "streamId": stream_id }),
                        );
                    }
                    access_revoked = true;
                    break;
                }
                _ => {}
            }
            if access_revoked {
                break;
            }
        }
        if access_revoked {
            break;
        }
    }

    if !access_revoked && is_current(&current, &account_id, &stream_id, generation) {
        let _ = app.emit(
            "desktop-direct-message-events-disconnected",
            json!({ "accountId": account_id, "streamId": stream_id }),
        );
    }
    DirectMessageEventsRuntime::clear_if_current(&current, &account_id, &stream_id, generation);
}

fn validate_messages_changed(value: &Value) -> Result<String, ApiError> {
    let event = value.as_object().ok_or_else(ApiError::response)?;
    if event.len() != 1 {
        return Err(ApiError::response());
    }
    let conversation_id = event
        .get("conversationId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_direct_message_id(conversation_id).map_err(|_| ApiError::response())?;
    Ok(conversation_id.to_owned())
}

fn validate_direct_message_id(value: &str) -> Result<(), ApiError> {
    let bytes = value.as_bytes();
    if bytes.len() != 36
        || !bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            14 => matches!(*byte, b'1'..=b'8'),
            19 => matches!(byte.to_ascii_lowercase(), b'8' | b'9' | b'a' | b'b'),
            _ => byte.is_ascii_hexdigit(),
        })
    {
        return Err(ApiError::validation(
            "Direct-message identifier is invalid.",
        ));
    }
    Ok(())
}
