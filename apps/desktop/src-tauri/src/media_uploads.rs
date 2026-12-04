use std::{collections::HashMap, time::Duration};

use reqwest::Method;
use serde::Serialize;
use serde_json::{json, Value};
use tauri::{ipc::Channel, State};

use crate::api_transport::{request_media_upload_part, MAX_RESPONSE_BYTES};
use crate::media_library_response::{
    read_media_asset_response, read_media_upload_session_response,
    validate_create_media_upload_response, validate_media_asset_matches,
    validate_media_part_response, validate_media_upload_input, MediaUploadPart, MediaUploadSession,
};
use crate::media_upload_file::{
    ensure_file_size_unchanged, fingerprint_file, open_media_file, read_part, sha256_hex,
    MediaUploadDropState,
};
use crate::validation::validate_room_id;
use crate::{current_config, request_json, request_json_with_limits, ApiError, DesktopApiState};

const MEDIA_COMPLETE_TIMEOUT: Duration = Duration::from_secs(120);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct UploadProgress {
    upload_id: String,
    uploaded_bytes: u64,
    total_bytes: u64,
    part_number: u64,
    part_count: u64,
}

#[tauri::command(rename_all = "camelCase")]
pub(super) fn desktop_media_file_info(
    path: String,
    drop_state: State<'_, MediaUploadDropState>,
) -> Result<Value, ApiError> {
    let media = open_media_file(&path, &drop_state)?;
    Ok(json!({
        "fileName": media.file_name,
        "fileSizeBytes": media.file_size_bytes,
    }))
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_create_media_upload(
    client_upload_id: String,
    file_name: String,
    file_size_bytes: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_media_upload_input(&client_upload_id, &file_name, file_size_bytes)?;
    let request = json!({
        "clientUploadId": client_upload_id.to_ascii_lowercase(),
        "fileName": file_name,
        "fileSizeBytes": file_size_bytes,
    });
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        "media-library/uploads",
        Some(request),
    )
    .await?;
    validate_create_media_upload_response(
        &response,
        &client_upload_id,
        &file_name,
        file_size_bytes,
    )?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_media_upload(
    upload_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&upload_id)
        .map_err(|_| ApiError::validation("Upload identifier is invalid."))?;
    let upload_id = upload_id.to_ascii_lowercase();
    let response = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("media-library/uploads/{upload_id}"),
        None,
    )
    .await?;
    read_media_upload_session_response(&response, Some(&upload_id))?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_upload_media_file(
    path: String,
    upload_id: String,
    on_progress: Channel<UploadProgress>,
    drop_state: State<'_, MediaUploadDropState>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&upload_id)
        .map_err(|_| ApiError::validation("Upload identifier is invalid."))?;
    let upload_id = upload_id.to_ascii_lowercase();
    let mut media = open_media_file(&path, &drop_state)?;
    let config = current_config(&state)?;
    let session_response = request_json(
        &config,
        Method::GET,
        &format!("media-library/uploads/{upload_id}"),
        None,
    )
    .await?;
    let session = read_media_upload_session_response(&session_response, Some(&upload_id))?;
    if session.file_name != media.file_name || session.file_size_bytes != media.file_size_bytes {
        return Err(ApiError::validation(
            "Choose the same video file that was used to start this upload.",
        ));
    }

    send_progress(&on_progress, &session, 0, 0);
    let session_for_fingerprinting = session.clone();
    let (mut media, fingerprints) = tauri::async_runtime::spawn_blocking(move || {
        let fingerprints = fingerprint_file(&mut media, &session_for_fingerprinting)?;
        Ok::<_, ApiError>((media, fingerprints))
    })
    .await
    .map_err(|_| ApiError::validation("The selected video file could not be read."))??;

    let completed_parts: HashMap<u64, &MediaUploadPart> = session
        .completed_parts
        .iter()
        .map(|part| (part.part_number, part))
        .collect();
    let mut uploaded_bytes = 0_u64;
    for fingerprint in &fingerprints.parts {
        let mut bytes = read_part(&mut media.file, fingerprint.size_bytes)?;
        let transfer_hash = sha256_hex(&bytes);
        if transfer_hash != fingerprint.sha256 {
            return Err(ApiError::validation(
                "The selected video changed while the upload was preparing.",
            ));
        }

        if let Some(stored) = completed_parts.get(&fingerprint.part_number) {
            if stored.size_bytes != fingerprint.size_bytes || stored.sha256 != fingerprint.sha256 {
                return Err(ApiError::validation(
                    "This video does not match the parts already stored for this upload.",
                ));
            }
        } else {
            let part_response = request_media_upload_part(
                &config,
                &format!(
                    "media-library/uploads/{upload_id}/parts/{}",
                    fingerprint.part_number
                ),
                std::mem::take(&mut bytes),
                &fingerprint.sha256,
            )
            .await?;
            validate_media_part_response(&part_response, fingerprint)?;
        }

        uploaded_bytes = uploaded_bytes.saturating_add(fingerprint.size_bytes);
        send_progress(
            &on_progress,
            &session,
            uploaded_bytes,
            fingerprint.part_number + 1,
        );
    }
    ensure_file_size_unchanged(&mut media.file, media.file_size_bytes)?;

    let complete_response = request_json_with_limits(
        &config,
        Method::POST,
        &format!("media-library/uploads/{upload_id}/complete"),
        None,
        MAX_RESPONSE_BYTES,
        MEDIA_COMPLETE_TIMEOUT,
    )
    .await?;
    let asset = read_media_asset_response(&complete_response)?;
    validate_media_asset_matches(
        &asset,
        &session.file_name,
        session.file_size_bytes,
        &fingerprints.sha256,
    )?;
    Ok(complete_response)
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
    });
}
