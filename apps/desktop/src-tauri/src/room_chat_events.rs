use std::sync::{Arc, Mutex};

use serde_json::{json, Value};
use tauri::{async_runtime::JoinHandle, AppHandle, Emitter, State};

use crate::api_transport::{open_event_stream, ApiConfig};
use crate::playback_response::validate_playback_response;
use crate::queue_response::validate_room_queue;
use crate::room_chat_message_contract::{read_message_mutation_event, read_messages_changed_event};
use crate::room_chat_typing_contract::{is_valid_uuid, read_typing_event};
use crate::sse::BoundedSseParser;
use crate::{current_config, ApiError, DesktopApiState};

#[derive(Default)]
pub(crate) struct RoomChatEventsRuntime {
    current: Arc<Mutex<TypingStreamState>>,
}

#[derive(Default)]
struct TypingStreamState {
    generation: u64,
    room_id: Option<String>,
    stream_id: Option<String>,
    task: Option<JoinHandle<()>>,
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_start_room_chat_events_stream(
    room_id: String,
    stream_id: String,
    app: AppHandle,
    state: State<'_, DesktopApiState>,
    runtime: State<'_, RoomChatEventsRuntime>,
) -> Result<(), ApiError> {
    validate_stream_uuid(&room_id)?;
    validate_stream_uuid(&stream_id)?;
    let config = current_config(&state)?;
    let generation = runtime.begin(&room_id, &stream_id);
    let path = format!("rooms/{room_id}/playback/events");
    let current = Arc::clone(&runtime.current);
    let stream_room_id = room_id.clone();
    let stream_stream_id = stream_id.clone();
    let task = tauri::async_runtime::spawn(run_typing_stream(
        config,
        path,
        stream_room_id,
        stream_stream_id,
        generation,
        app,
        current,
    ));
    runtime.set_task(&room_id, &stream_id, generation, task);
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) fn desktop_stop_room_chat_events_stream(
    room_id: String,
    stream_id: String,
    runtime: State<'_, RoomChatEventsRuntime>,
) -> Result<(), ApiError> {
    validate_stream_uuid(&room_id)?;
    validate_stream_uuid(&stream_id)?;
    runtime.stop(&room_id, &stream_id);
    Ok(())
}

impl RoomChatEventsRuntime {
    fn begin(&self, room_id: &str, stream_id: &str) -> u64 {
        let mut state = self
            .current
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        state.generation = state.generation.wrapping_add(1);
        if let Some(task) = state.task.take() {
            task.abort();
        }
        state.room_id = Some(room_id.to_owned());
        state.stream_id = Some(stream_id.to_owned());
        state.generation
    }

    fn set_task(&self, room_id: &str, stream_id: &str, generation: u64, task: JoinHandle<()>) {
        let mut state = self
            .current
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if state.generation == generation
            && state.room_id.as_deref() == Some(room_id)
            && state.stream_id.as_deref() == Some(stream_id)
        {
            state.task = Some(task);
        } else {
            task.abort();
        }
    }

    fn stop(&self, room_id: &str, stream_id: &str) {
        let mut state = self
            .current
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if state.room_id.as_deref() != Some(room_id)
            || state.stream_id.as_deref() != Some(stream_id)
        {
            return;
        }
        state.generation = state.generation.wrapping_add(1);
        state.room_id = None;
        state.stream_id = None;
        if let Some(task) = state.task.take() {
            task.abort();
        }
    }

    fn clear_if_current(
        current: &Mutex<TypingStreamState>,
        room_id: &str,
        stream_id: &str,
        generation: u64,
    ) {
        let mut state = current.lock().unwrap_or_else(|error| error.into_inner());
        if state.generation == generation
            && state.room_id.as_deref() == Some(room_id)
            && state.stream_id.as_deref() == Some(stream_id)
        {
            state.generation = state.generation.wrapping_add(1);
            state.room_id = None;
            state.stream_id = None;
            state.task = None;
        }
    }
}

fn is_current(
    current: &Mutex<TypingStreamState>,
    room_id: &str,
    stream_id: &str,
    generation: u64,
) -> bool {
    let state = current.lock().unwrap_or_else(|error| error.into_inner());
    state.generation == generation
        && state.room_id.as_deref() == Some(room_id)
        && state.stream_id.as_deref() == Some(stream_id)
}

async fn run_typing_stream(
    config: ApiConfig,
    path: String,
    room_id: String,
    stream_id: String,
    generation: u64,
    app: AppHandle,
    current: Arc<Mutex<TypingStreamState>>,
) {
    let mut response = match open_event_stream(&config, &path).await {
        Ok(response) => response,
        Err(error) => {
            if is_current(&current, &room_id, &stream_id, generation) {
                if matches!(error.status, Some(401 | 403 | 404)) {
                    emit_room_event(
                        &app,
                        "desktop-room-chat-events-revoked",
                        &room_id,
                        &stream_id,
                        None,
                    );
                } else {
                    emit_room_event(
                        &app,
                        "desktop-room-chat-events-disconnected",
                        &room_id,
                        &stream_id,
                        error.status,
                    );
                }
            }
            RoomChatEventsRuntime::clear_if_current(&current, &room_id, &stream_id, generation);
            return;
        }
    };

    if is_current(&current, &room_id, &stream_id, generation) {
        emit_room_event(
            &app,
            "desktop-room-chat-events-connected",
            &room_id,
            &stream_id,
            None,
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
                "snapshot" | "queue" => {
                    // Forward only a refresh signal after validating the native wire shape.
                    // The playback controller fetches a fresh authoritative snapshot.
                    let value = serde_json::from_str::<Value>(&frame.data).ok();
                    let valid = value.is_some_and(|value| {
                        if frame.event == "snapshot" {
                            validate_playback_response(value, &room_id).is_ok()
                        } else {
                            validate_room_queue(value, &room_id).is_ok()
                        }
                    });
                    if valid && is_current(&current, &room_id, &stream_id, generation) {
                        let event = if frame.event == "snapshot" {
                            "desktop-room-playback-changed"
                        } else {
                            "desktop-room-queue-changed"
                        };
                        let _ = app.emit(event, json!({ "roomId": room_id, "streamId": stream_id }));
                    }
                }
                "messages" => {
                    let latest_message_sequence = serde_json::from_str::<Value>(&frame.data)
                        .ok()
                        .and_then(|value| read_messages_changed_event(&value));
                    if let Some(latest_message_sequence) = latest_message_sequence {
                        if is_current(&current, &room_id, &stream_id, generation) {
                            let _ = app.emit(
                                "desktop-room-chat-messages-changed",
                                json!({
                                    "roomId": room_id,
                                    "streamId": stream_id,
                                    "latestMessageSequence": latest_message_sequence,
                                }),
                            );
                        }
                    }
                }
                "message-change" => {
                    let changed = serde_json::from_str::<Value>(&frame.data)
                        .ok()
                        .is_some_and(|value| read_message_mutation_event(&value));
                    if changed && is_current(&current, &room_id, &stream_id, generation) {
                        let _ = app.emit(
                            "desktop-room-chat-message-changed",
                            json!({ "roomId": room_id, "streamId": stream_id, "changed": true }),
                        );
                    }
                }
                "typing" => {
                    let event = serde_json::from_str::<Value>(&frame.data)
                        .ok()
                        .and_then(|value| read_typing_event(&value));
                    if let Some(event) = event {
                        if is_current(&current, &room_id, &stream_id, generation) {
                            let _ = app.emit(
                                "desktop-room-chat-typing",
                                json!({
                                    "roomId": room_id,
                                    "streamId": stream_id,
                                    "event": event,
                                }),
                            );
                        }
                    }
                }
                "access-revoked" => {
                    if is_current(&current, &room_id, &stream_id, generation) {
                        emit_room_event(
                            &app,
                            "desktop-room-chat-events-revoked",
                            &room_id,
                            &stream_id,
                            None,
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

    if !access_revoked && is_current(&current, &room_id, &stream_id, generation) {
        emit_room_event(
            &app,
            "desktop-room-chat-events-disconnected",
            &room_id,
            &stream_id,
            None,
        );
    }
    RoomChatEventsRuntime::clear_if_current(&current, &room_id, &stream_id, generation);
}

fn emit_room_event(
    app: &AppHandle,
    event_name: &str,
    room_id: &str,
    stream_id: &str,
    status: Option<u16>,
) {
    let mut payload = json!({ "roomId": room_id, "streamId": stream_id });
    if let (Some(status), Some(payload)) = (status, payload.as_object_mut()) {
        payload.insert("status".to_owned(), json!(status));
    }
    let _ = app.emit(event_name, payload);
}

fn validate_stream_uuid(value: &str) -> Result<(), ApiError> {
    if is_valid_uuid(value) {
        Ok(())
    } else {
        Err(ApiError::validation("A valid UUID is required."))
    }
}
