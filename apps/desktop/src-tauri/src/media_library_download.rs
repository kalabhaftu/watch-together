use std::{
    fs::{self, File, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::{ipc::Channel, AppHandle, Manager, State};

use crate::media_download_cache;
use crate::media_download_cancellation::DownloadGuard;
use crate::media_library_response::read_media_asset_by_id;
use crate::{
    current_config, request_json, request_media_download, validate_room_id, ApiError,
    DesktopApiState,
};

const PROGRESS_INTERVAL: Duration = Duration::from_millis(250);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct MediaDownloadProgress {
    asset_id: String,
    downloaded_bytes: u64,
    total_bytes: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct MediaDownloadResult {
    asset_id: String,
    file_name: String,
    file_size_bytes: u64,
    sha256: String,
    cache_status: &'static str,
}

struct PartialDownload {
    path: PathBuf,
    file: Option<File>,
}

impl PartialDownload {
    fn create(directory: &Path, asset_id: &str) -> Result<Self, ApiError> {
        let timestamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|_| ApiError::media_download_failed())?
            .as_nanos();
        for attempt in 0..32_u32 {
            let path = directory.join(format!(".watch-{asset_id}-{timestamp}-{attempt}.partial"));
            match OpenOptions::new().write(true).create_new(true).open(&path) {
                Ok(file) => {
                    return Ok(Self {
                        path,
                        file: Some(file),
                    })
                }
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(_) => return Err(ApiError::media_download_failed()),
            }
        }
        Err(ApiError::media_download_failed())
    }

    fn write_chunk(&mut self, bytes: &[u8]) -> Result<(), ApiError> {
        self.file
            .as_mut()
            .ok_or_else(ApiError::media_download_failed)?
            .write_all(bytes)
            .map_err(|_| ApiError::media_download_failed())
    }

    fn sync_and_close(&mut self) -> Result<(), ApiError> {
        let Some(file) = self.file.take() else {
            return Err(ApiError::media_download_failed());
        };
        file.sync_all()
            .map_err(|_| ApiError::media_download_failed())
    }
}

impl Drop for PartialDownload {
    fn drop(&mut self) {
        self.file.take();
        let _ = fs::remove_file(&self.path);
    }
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_download_media_asset(
    app: AppHandle,
    download_id: String,
    asset_id: String,
    expected_account_id: String,
    keep_local_copy: bool,
    on_progress: Channel<MediaDownloadProgress>,
    state: State<'_, DesktopApiState>,
) -> Result<MediaDownloadResult, ApiError> {
    validate_room_id(&asset_id)
        .map_err(|_| ApiError::validation("Media identifier is invalid."))?;
    validate_room_id(&expected_account_id)
        .map_err(|_| ApiError::validation("Account identifier is invalid."))?;
    let asset_id = asset_id.to_ascii_lowercase();
    let expected_account_id = expected_account_id.to_ascii_lowercase();
    let mut download = DownloadGuard::register(&download_id, &expected_account_id, &asset_id)?;
    let cache_generation = media_download_cache::current_generation();
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &expected_account_id).await?;

    let library = request_json(&config, reqwest::Method::GET, "media-library", None).await?;
    let asset = read_media_asset_by_id(&library, &asset_id)?;
    ensure_current_account(&state, &config, &expected_account_id).await?;

    let download_dir = app
        .path()
        .download_dir()
        .map_err(|_| ApiError::media_download_failed())?;
    fs::create_dir_all(&download_dir).map_err(|_| ApiError::media_download_failed())?;
    let mut partial = PartialDownload::create(&download_dir, &asset.id)?;
    let _ = on_progress.send(MediaDownloadProgress {
        asset_id: asset.id.clone(),
        downloaded_bytes: 0,
        total_bytes: asset.file_size_bytes,
    });
    let output = partial
        .file
        .as_ref()
        .ok_or_else(ApiError::media_download_failed)?
        .try_clone()
        .map_err(|_| ApiError::media_download_failed())?;
    let cache_app = app.clone();
    let cache_account = expected_account_id.clone();
    let cache_asset = asset.id.clone();
    let cache_hash = asset.sha256.clone();
    let cache_size = asset.file_size_bytes;
    let cancellation = download.cancellation().clone();
    let cache_hit = if keep_local_copy {
        tokio::task::spawn_blocking(move || {
            let mut output = output;
            media_download_cache::copy_cached(
                &cache_app,
                &cache_account,
                &cache_asset,
                &cache_hash,
                cache_size,
                &mut output,
                || *cancellation.borrow(),
            )
        })
        .await
        .map_err(|_| ApiError::media_download_failed())??
    } else {
        false
    };
    if *download.cancellation().borrow() {
        return Err(ApiError::media_download_cancelled());
    }
    let mut downloaded_bytes = asset.file_size_bytes;
    if !cache_hit {
        let mut response =
            request_media_download(&config, &format!("media-library/{}/content", asset.id)).await?;
        if response
            .content_length()
            .is_some_and(|content_length| content_length != asset.file_size_bytes)
        {
            return Err(ApiError::response());
        }

        let mut hasher = Sha256::new();
        downloaded_bytes = 0;
        let mut last_progress_at = Instant::now();
        loop {
            let chunk = tokio::select! {
                biased;
                _ = download.cancellation().changed() => return Err(ApiError::media_download_cancelled()),
                result = response.chunk() => result.map_err(|_| ApiError::media_download_failed())?,
            };
            let Some(chunk) = chunk else { break };
            let next_downloaded_bytes = downloaded_bytes
                .checked_add(chunk.len() as u64)
                .filter(|size| *size <= asset.file_size_bytes)
                .ok_or_else(ApiError::response)?;
            partial.write_chunk(&chunk)?;
            hasher.update(&chunk);
            downloaded_bytes = next_downloaded_bytes;
            if downloaded_bytes == asset.file_size_bytes
                || last_progress_at.elapsed() >= PROGRESS_INTERVAL
            {
                let _ = on_progress.send(MediaDownloadProgress {
                    asset_id: asset.id.clone(),
                    downloaded_bytes,
                    total_bytes: asset.file_size_bytes,
                });
                last_progress_at = Instant::now();
            }
        }
        if downloaded_bytes != asset.file_size_bytes
            || digest_hex(hasher.finalize()) != asset.sha256
        {
            return Err(ApiError::response());
        }
    }
    if cache_hit {
        let current_library =
            request_json(&config, reqwest::Method::GET, "media-library", None).await?;
        let current_asset = read_media_asset_by_id(&current_library, &asset.id)?;
        if current_asset.file_size_bytes != asset.file_size_bytes
            || current_asset.sha256 != asset.sha256
        {
            return Err(ApiError::response());
        }
        let _ = on_progress.send(MediaDownloadProgress {
            asset_id: asset.id.clone(),
            downloaded_bytes: asset.file_size_bytes,
            total_bytes: asset.file_size_bytes,
        });
    }
    partial.sync_and_close()?;
    ensure_current_account(&state, &config, &expected_account_id).await?;

    let suggested_file_name = safe_download_file_name(&asset.file_name);
    download.begin_publish()?;
    let file_name = publish_download(&partial.path, &download_dir, &suggested_file_name)?;
    let cache_status = if cache_hit {
        "reused"
    } else if !keep_local_copy {
        "none"
    } else {
        let cache_app = app.clone();
        let cache_account = expected_account_id.clone();
        let cache_asset = asset.id.clone();
        let cache_hash = asset.sha256.clone();
        let source = partial.path.clone();
        let stored = tokio::task::spawn_blocking(move || {
            media_download_cache::store_cached(
                &cache_app,
                &cache_account,
                &cache_asset,
                &cache_hash,
                cache_size,
                &source,
                cache_generation,
            )
        })
        .await
        .unwrap_or(false);
        if stored {
            "stored"
        } else {
            "unavailable"
        }
    };
    Ok(MediaDownloadResult {
        asset_id: asset.id,
        file_name,
        file_size_bytes: downloaded_bytes,
        sha256: asset.sha256,
        cache_status,
    })
}

pub(crate) async fn ensure_active_account(
    config: &crate::ApiConfig,
    expected_account_id: &str,
) -> Result<(), ApiError> {
    let response = request_json(config, reqwest::Method::GET, "auth/me", None).await?;
    let account_id = response
        .as_object()
        .filter(|object| object.len() == 1)
        .and_then(|object| object.get("user"))
        .and_then(Value::as_object)
        .and_then(|user| user.get("id"))
        .and_then(Value::as_str)
        .ok_or_else(|| ApiError::validation("Sign in before downloading media."))?;
    validate_room_id(account_id).map_err(|_| ApiError::response())?;
    if account_id.to_ascii_lowercase() != expected_account_id {
        return Err(ApiError::validation(
            "The active account changed. Refresh your media library and try again.",
        ));
    }
    Ok(())
}

pub(crate) async fn ensure_current_account(
    state: &DesktopApiState,
    config: &crate::ApiConfig,
    expected_account_id: &str,
) -> Result<(), ApiError> {
    crate::api_transport::ensure_current_config(state, config)?;
    ensure_active_account(config, expected_account_id).await?;
    crate::api_transport::ensure_current_config(state, config)
}

fn publish_download(
    partial_path: &Path,
    directory: &Path,
    original_name: &str,
) -> Result<String, ApiError> {
    for suffix in 0..10_000_u32 {
        let file_name = collision_name(original_name, suffix);
        let destination = directory.join(&file_name);
        match fs::hard_link(partial_path, &destination) {
            Ok(()) => return Ok(file_name),
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(_) => return Err(ApiError::media_download_failed()),
        }
    }
    Err(ApiError::media_download_failed())
}

fn collision_name(original_name: &str, suffix: u32) -> String {
    if suffix == 0 {
        return original_name.to_owned();
    }
    let extension_start = original_name
        .rfind('.')
        .filter(|position| *position > 0)
        .unwrap_or(original_name.len());
    let (stem, extension) = original_name.split_at(extension_start);
    format!("{stem} ({suffix}){extension}")
}

fn safe_download_file_name(value: &str) -> String {
    let sanitized: String = value
        .chars()
        .map(|character| {
            if character.is_control()
                || matches!(
                    character,
                    '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*'
                )
            {
                '_'
            } else {
                character
            }
        })
        .collect();
    let mut file_name = sanitized.trim_end_matches([' ', '.']).to_owned();
    if file_name.is_empty() {
        return "video.mp4".to_owned();
    }
    if file_name.starts_with('.') {
        file_name.insert_str(0, "video");
    }

    let stem = file_name.split('.').next().unwrap_or_default();
    let device_name = stem.trim_end_matches([' ', '.']).to_ascii_uppercase();
    let is_reserved_device_name = matches!(device_name.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ["COM", "LPT"].iter().any(|prefix| {
            device_name.strip_prefix(prefix).is_some_and(|suffix| {
                suffix.len() == 1 && matches!(suffix.as_bytes()[0], b'1'..=b'9')
            })
        });
    if is_reserved_device_name {
        file_name.insert(0, '_');
    }
    file_name
}

fn digest_hex(digest: impl AsRef<[u8]>) -> String {
    let mut output = String::with_capacity(digest.as_ref().len() * 2);
    for byte in digest.as_ref() {
        use std::fmt::Write as _;
        let _ = write!(output, "{byte:02x}");
    }
    output
}
