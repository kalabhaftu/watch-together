use std::{
    collections::HashMap,
    thread,
    time::{Duration, Instant},
};

use reqwest::Method;
use serde::Serialize;
use serde_json::{json, Value};
use tauri::{ipc::Channel, State};

use crate::api_transport::request_media_upload_part;
use crate::media_library_download::ensure_current_account;
use crate::media_library_response::{
    read_media_upload_status_response, validate_create_media_upload_response,
    validate_media_asset_matches, validate_media_part_response, validate_media_upload_input,
    MediaUploadCompletionError, MediaUploadCompletionState, MediaUploadPart, MediaUploadSession,
    MediaUploadStatusResponse,
};
pub(crate) use crate::media_upload_file::MediaUploadDropState;
use crate::media_upload_file::{
    ensure_media_file_size, open_dropped_media_file, prepare_dropped_media_file, read_media_part,
    seek_to_media_part, sha256_hex,
};
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

const MEDIA_COMPLETION_MAX_WAIT: Duration = Duration::from_secs(24 * 60 * 60);
const MEDIA_COMPLETION_POLL_START: Duration = Duration::from_secs(1);
const MEDIA_COMPLETION_POLL_MAX: Duration = Duration::from_secs(5);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct UploadProgress {
    upload_id: String,
    uploaded_bytes: u64,
    total_bytes: u64,
    part_number: u64,
    part_count: u64,
    phase: &'static str,
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_media_file_info(
    path: String,
    account_id: String,
    drop_state: State<'_, MediaUploadDropState>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&account_id)
        .map_err(|_| ApiError::validation("Account identifier is invalid."))?;
    let config = current_config(&state)?;
    let authenticated_account_id = authenticated_account_id(&config).await?;
    if account_id.to_ascii_lowercase() != authenticated_account_id {
        return Err(ApiError::validation(
            "The selected account does not match the signed-in account.",
        ));
    }
    let drop_state = drop_state.inner().clone();
    let prepared = tauri::async_runtime::spawn_blocking(move || {
        prepare_dropped_media_file(&path, &authenticated_account_id, &drop_state)
    })
    .await
    .map_err(|_| ApiError::validation("The dropped video file could not be prepared."))??;
    Ok(json!({
        "fileName": prepared.file_name,
        "fileSizeBytes": prepared.file_size_bytes,
        "sha256": prepared.sha256,
        "clientUploadId": prepared.client_upload_id,
    }))
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_create_media_upload(
    client_upload_id: String,
    expected_account_id: String,
    file_name: String,
    file_size_bytes: u64,
    drop_state: State<'_, MediaUploadDropState>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_media_upload_input(&client_upload_id, &file_name, file_size_bytes)?;
    validate_room_id(&expected_account_id)
        .map_err(|_| ApiError::validation("Account identifier is invalid."))?;
    let config = current_config(&state)?;
    let authenticated_account_id = authenticated_account_id(&config).await?;
    let prepared = drop_state.prepared_by_client_upload_id(&client_upload_id)?;
    if expected_account_id.to_ascii_lowercase() != authenticated_account_id
        || prepared.account_id != authenticated_account_id
        || prepared.file_name != file_name
        || prepared.file_size_bytes != file_size_bytes
    {
        return Err(ApiError::validation(
            "Drop and prepare this video while signed in to the current account.",
        ));
    }
    let request = json!({
        "clientUploadId": client_upload_id.to_ascii_lowercase(),
        "expectedAccountId": expected_account_id.to_ascii_lowercase(),
        "fileName": file_name,
        "fileSizeBytes": file_size_bytes,
    });
    let response = request_json(
        &config,
        Method::POST,
        "media-library/uploads",
        Some(request),
    )
    .await?;
    ensure_current_account(&state, &config, &expected_account_id.to_ascii_lowercase()).await?;
    validate_create_media_upload_response(
        &response,
        &client_upload_id,
        &file_name,
        file_size_bytes,
        &prepared.sha256,
    )?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_media_upload(
    upload_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&upload_id)
        .map_err(|_| ApiError::validation("Upload identifier is invalid."))?;
    let upload_id = upload_id.to_ascii_lowercase();
    validate_room_id(&expected_account_id)?;
    let account_id = expected_account_id.to_ascii_lowercase();
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &account_id).await?;
    let response = request_json(
        &config,
        Method::GET,
        &format!("media-library/uploads/{upload_id}"),
        None,
    )
    .await?;
    ensure_current_account(&state, &config, &account_id).await?;
    read_media_upload_status_response(&response, &upload_id)?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_upload_media_file(
    path: String,
    upload_id: String,
    expected_account_id: String,
    on_progress: Channel<UploadProgress>,
    drop_state: State<'_, MediaUploadDropState>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&upload_id)
        .map_err(|_| ApiError::validation("Upload identifier is invalid."))?;
    let upload_id = upload_id.to_ascii_lowercase();
    validate_room_id(&expected_account_id)?;
    let expected_account_id = expected_account_id.to_ascii_lowercase();
    let mut media = open_dropped_media_file(&path, &drop_state)?;
    let config = current_config(&state)?;
    let authenticated_account_id = authenticated_account_id(&config).await?;
    if authenticated_account_id != expected_account_id {
        return Err(ApiError::validation(
            "The active account changed. Refresh your media library and try again.",
        ));
    }
    let session_response = request_json(
        &config,
        Method::GET,
        &format!("media-library/uploads/{upload_id}"),
        None,
    )
    .await?;
    ensure_current_account(&state, &config, &expected_account_id).await?;
    let status = read_media_upload_status_response(&session_response, &upload_id)?;
    let cached_preparation = drop_state.prepared_file(&path).ok();
    let prepared = match cached_preparation {
        Some(prepared) => prepared,
        _ => {
            let state = drop_state.inner().clone();
            let path_for_preparation = path.clone();
            let account_id = authenticated_account_id.clone();
            tauri::async_runtime::spawn_blocking(move || {
                prepare_dropped_media_file(&path_for_preparation, &account_id, &state)
            })
            .await
            .map_err(|_| ApiError::validation("The dropped video file could not be prepared."))??
        }
    };
    let session = match status {
        MediaUploadStatusResponse::Item(asset) => {
            validate_media_asset_matches(
                &asset,
                &prepared.file_name,
                prepared.file_size_bytes,
                &prepared.sha256,
            )?;
            return Ok(session_response);
        }
        MediaUploadStatusResponse::Upload(session) => session,
    };
    if prepared.account_id != authenticated_account_id
        || session.client_upload_id != prepared.client_upload_id
        || session.file_name != prepared.file_name
        || session.file_name != media.file_name
        || session.file_size_bytes != prepared.file_size_bytes
        || session.file_size_bytes != media.file_size_bytes
        || media.canonical_path != prepared.canonical_path
    {
        return Err(ApiError::validation(
            "Choose the same video file that was used to start this upload.",
        ));
    }

    if session.completion_state == MediaUploadCompletionState::Failed
        && session.completion_error == Some(MediaUploadCompletionError::InvalidContainer)
    {
        return Err(ApiError::validation(
            "This upload is not a supported video container. Cancel it and choose another file.",
        ));
    }

    if session.completion_state == MediaUploadCompletionState::Processing {
        let _ = on_progress.send(UploadProgress {
            upload_id: session.id.clone(),
            uploaded_bytes: session.file_size_bytes,
            total_bytes: session.file_size_bytes,
            part_number: session.part_count,
            part_count: session.part_count,
            phase: "processing",
        });
        return wait_for_media_upload_completion(
            &state,
            &config,
            &session,
            &prepared.sha256,
            &expected_account_id,
            &on_progress,
        )
        .await;
    }

    let completed_parts: HashMap<u64, &MediaUploadPart> = session
        .completed_parts
        .iter()
        .map(|part| (part.part_number, part))
        .collect();
    for stored in &session.completed_parts {
        let fingerprint = prepared
            .parts
            .get(stored.part_number as usize)
            .ok_or_else(ApiError::response)?;
        if stored.size_bytes != fingerprint.size_bytes || stored.sha256 != fingerprint.sha256 {
            return Err(ApiError::validation(
                "This video does not match the parts already stored for this upload.",
            ));
        }
    }

    send_progress(&on_progress, &session, 0, 0);
    let mut uploaded_bytes = 0_u64;
    let mut completed_count = 0_u64;
    for stored in &session.completed_parts {
        let fingerprint = prepared
            .parts
            .get(stored.part_number as usize)
            .ok_or_else(ApiError::response)?;
        seek_to_media_part(&mut media.file, stored.part_number)?;
        let bytes = read_media_part(&mut media.file, fingerprint.size_bytes)?;
        if sha256_hex(&bytes) != fingerprint.sha256 || fingerprint.sha256 != stored.sha256 {
            return Err(ApiError::validation(
                "This video does not match the parts already stored for this upload.",
            ));
        }
        uploaded_bytes = uploaded_bytes.saturating_add(fingerprint.size_bytes);
        completed_count += 1;
        send_progress(&on_progress, &session, uploaded_bytes, completed_count);
    }

    for fingerprint in &prepared.parts {
        if completed_parts.contains_key(&fingerprint.part_number) {
            continue;
        }
        ensure_current_account(&state, &config, &expected_account_id).await?;
        seek_to_media_part(&mut media.file, fingerprint.part_number)?;
        let bytes = read_media_part(&mut media.file, fingerprint.size_bytes)?;
        if sha256_hex(&bytes) != fingerprint.sha256 {
            return Err(ApiError::validation(
                "The selected video changed after its upload was prepared.",
            ));
        }
        let part_response = request_media_upload_part(
            &config,
            &format!(
                "media-library/uploads/{upload_id}/parts/{}",
                fingerprint.part_number
            ),
            bytes,
            &fingerprint.sha256,
        )
        .await?;
        validate_media_part_response(&part_response, fingerprint)?;
        uploaded_bytes = uploaded_bytes.saturating_add(fingerprint.size_bytes);
        completed_count += 1;
        send_progress(&on_progress, &session, uploaded_bytes, completed_count);
    }
    ensure_media_file_size(&media.file, media.file_size_bytes)?;
    ensure_current_account(&state, &config, &expected_account_id).await?;

    let complete_response = request_json(
        &config,
        Method::POST,
        &format!("media-library/uploads/{upload_id}/complete"),
        None,
    )
    .await?;
    ensure_current_account(&state, &config, &expected_account_id).await?;
    match read_media_upload_status_response(&complete_response, &upload_id)? {
        MediaUploadStatusResponse::Item(asset) => {
            validate_media_asset_matches(
                &asset,
                &session.file_name,
                session.file_size_bytes,
                &prepared.sha256,
            )?;
            Ok(complete_response)
        }
        MediaUploadStatusResponse::Upload(status) => {
            match status.completion_state {
                MediaUploadCompletionState::Processing => {}
                MediaUploadCompletionState::Uploading => {
                    return Err(ApiError::validation(
                        "A stored part was missing. Drop the same file again to resume completion.",
                    ));
                }
                MediaUploadCompletionState::Failed => {
                    return Err(completion_failure(status.completion_error));
                }
            }
            wait_for_media_upload_completion(
                &state,
                &config,
                &session,
                &prepared.sha256,
                &expected_account_id,
                &on_progress,
            )
            .await
        }
    }
}

fn send_progress(
    channel: &Channel<UploadProgress>,
    session: &MediaUploadSession,
    uploaded_bytes: u64,
    part_number: u64,
) {
    let _ = channel.send(UploadProgress {
        upload_id: session.id.clone(),
        uploaded_bytes,
        total_bytes: session.file_size_bytes,
        part_number,
        part_count: session.part_count,
        phase: "uploading",
    });
}

async fn wait_for_media_upload_completion(
    state: &DesktopApiState,
    config: &crate::api_transport::ApiConfig,
    session: &MediaUploadSession,
    expected_sha256: &str,
    expected_account_id: &str,
    on_progress: &Channel<UploadProgress>,
) -> Result<Value, ApiError> {
    let started = Instant::now();
    let mut delay = MEDIA_COMPLETION_POLL_START;
    loop {
        if started.elapsed() >= MEDIA_COMPLETION_MAX_WAIT {
            return Err(ApiError::validation(
                "Video finalization is still pending. Drop the same file later to resume.",
            ));
        }
        ensure_current_account(state, config, expected_account_id).await?;
        let response = request_json(
            config,
            Method::GET,
            &format!("media-library/uploads/{}", session.id),
            None,
        )
        .await?;
        ensure_current_account(state, config, expected_account_id).await?;
        match read_media_upload_status_response(&response, &session.id)? {
            MediaUploadStatusResponse::Item(asset) => {
                validate_media_asset_matches(
                    &asset,
                    &session.file_name,
                    session.file_size_bytes,
                    expected_sha256,
                )?;
                return Ok(response);
            }
            MediaUploadStatusResponse::Upload(status) => match status.completion_state {
                MediaUploadCompletionState::Processing => {
                    let _ = on_progress.send(UploadProgress {
                        upload_id: session.id.clone(),
                        uploaded_bytes: session.file_size_bytes,
                        total_bytes: session.file_size_bytes,
                        part_number: session.part_count,
                        part_count: session.part_count,
                        phase: "processing",
                    });
                }
                MediaUploadCompletionState::Uploading => {
                    return Err(ApiError::validation(
                        "The upload needs another part. Drop the same file again to resume it.",
                    ));
                }
                MediaUploadCompletionState::Failed => {
                    return Err(completion_failure(status.completion_error));
                }
            },
        }
        let _ = tauri::async_runtime::spawn_blocking(move || thread::sleep(delay)).await;
        delay = (delay * 2).min(MEDIA_COMPLETION_POLL_MAX);
    }
}

fn completion_failure(error: Option<MediaUploadCompletionError>) -> ApiError {
    match error {
        Some(MediaUploadCompletionError::InvalidContainer) => ApiError::validation(
            "This upload is not a supported video container. Cancel it and choose another file.",
        ),
        Some(MediaUploadCompletionError::PartMissing) => ApiError::validation(
            "A stored part is missing. Drop the same file again to resume completion.",
        ),
        Some(MediaUploadCompletionError::StorageError) => ApiError::validation(
            "The video could not be finalized. Drop the same file again to retry.",
        ),
        None => ApiError::response(),
    }
}

fn read_current_account_id(value: &Value) -> Result<String, ApiError> {
    let response = value
        .as_object()
        .filter(|response| response.len() == 1)
        .ok_or_else(ApiError::response)?;
    let account_id = response
        .get("user")
        .and_then(Value::as_object)
        .and_then(|user| user.get("id"))
        .and_then(Value::as_str)
        .ok_or_else(|| ApiError::validation("Sign in before uploading media."))?;
    validate_room_id(account_id).map_err(|_| ApiError::response())?;
    Ok(account_id.to_ascii_lowercase())
}

async fn authenticated_account_id(
    config: &crate::api_transport::ApiConfig,
) -> Result<String, ApiError> {
    let identity = request_json(config, Method::GET, "auth/me", None).await?;
    read_current_account_id(&identity)
}
