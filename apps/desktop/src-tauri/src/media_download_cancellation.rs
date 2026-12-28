use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicU8, Ordering},
        Arc, Mutex, OnceLock,
    },
};

use tokio::sync::watch;

use crate::{validate_room_id, ApiError};

const ACTIVE: u8 = 0;
const CANCELLED: u8 = 1;
const PUBLISHING: u8 = 2;

struct DownloadEntry {
    account_id: String,
    asset_id: String,
    state: Arc<AtomicU8>,
    cancellation: watch::Sender<bool>,
}

fn downloads() -> &'static Mutex<HashMap<String, DownloadEntry>> {
    static DOWNLOADS: OnceLock<Mutex<HashMap<String, DownloadEntry>>> = OnceLock::new();
    DOWNLOADS.get_or_init(|| Mutex::new(HashMap::new()))
}

pub(crate) struct DownloadGuard {
    id: String,
    state: Arc<AtomicU8>,
    cancellation: watch::Receiver<bool>,
}

impl DownloadGuard {
    pub(crate) fn register(id: &str, account_id: &str, asset_id: &str) -> Result<Self, ApiError> {
        validate_room_id(id)
            .map_err(|_| ApiError::validation("Download identifier is invalid."))?;
        let id = id.to_ascii_lowercase();
        let mut entries = downloads()
            .lock()
            .map_err(|_| ApiError::media_download_failed())?;
        if entries.len() >= 4 || entries.contains_key(&id) {
            return Err(ApiError::validation(
                "Too many active downloads or duplicate download identifier.",
            ));
        }
        let state = Arc::new(AtomicU8::new(ACTIVE));
        let (sender, cancellation) = watch::channel(false);
        entries.insert(
            id.clone(),
            DownloadEntry {
                account_id: account_id.to_owned(),
                asset_id: asset_id.to_owned(),
                state: Arc::clone(&state),
                cancellation: sender,
            },
        );
        Ok(Self {
            id,
            state,
            cancellation,
        })
    }

    pub(crate) fn cancellation(&mut self) -> &mut watch::Receiver<bool> {
        &mut self.cancellation
    }

    pub(crate) fn begin_publish(&self) -> Result<(), ApiError> {
        self.state
            .compare_exchange(ACTIVE, PUBLISHING, Ordering::AcqRel, Ordering::Acquire)
            .map(|_| ())
            .map_err(|_| ApiError::media_download_cancelled())
    }
}

impl Drop for DownloadGuard {
    fn drop(&mut self) {
        if let Ok(mut entries) = downloads().lock() {
            entries.remove(&self.id);
        }
    }
}

#[tauri::command(rename_all = "camelCase")]
pub(super) fn desktop_cancel_media_download(
    download_id: String,
    asset_id: String,
    expected_account_id: String,
) -> Result<bool, ApiError> {
    for id in [&download_id, &asset_id, &expected_account_id] {
        validate_room_id(id)
            .map_err(|_| ApiError::validation("Download identifiers are invalid."))?;
    }
    let entries = downloads()
        .lock()
        .map_err(|_| ApiError::media_download_failed())?;
    let Some(entry) = entries.get(&download_id.to_ascii_lowercase()) else {
        return Ok(false);
    };
    if entry.asset_id != asset_id.to_ascii_lowercase()
        || entry.account_id != expected_account_id.to_ascii_lowercase()
    {
        return Ok(false);
    }
    if entry
        .state
        .compare_exchange(ACTIVE, CANCELLED, Ordering::AcqRel, Ordering::Acquire)
        .is_err()
    {
        return Ok(false);
    }
    let _ = entry.cancellation.send(true);
    Ok(true)
}
