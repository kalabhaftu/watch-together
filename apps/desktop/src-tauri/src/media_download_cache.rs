use std::{
    fs::{self, File, OpenOptions},
    io::{Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::{SystemTime, UNIX_EPOCH},
};

use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};

use crate::{validate_room_id, ApiError};

const MAX_CACHE_BYTES: u64 = 512 * 1024 * 1024;
const MAX_ENTRY_BYTES: u64 = 256 * 1024 * 1024;

fn generation() -> &'static Mutex<u64> {
    static GENERATION: OnceLock<Mutex<u64>> = OnceLock::new();
    GENERATION.get_or_init(|| Mutex::new(0))
}

pub(crate) fn current_generation() -> Option<u64> {
    generation().lock().ok().map(|value| *value)
}

fn directory(app: &AppHandle) -> Result<PathBuf, ApiError> {
    let path = app
        .path()
        .app_cache_dir()
        .map_err(|_| ApiError::media_download_failed())?
        .join("private-media-v1");
    fs::create_dir_all(&path).map_err(|_| ApiError::media_download_failed())?;
    if !fs::symlink_metadata(&path)
        .map_err(|_| ApiError::media_download_failed())?
        .is_dir()
    {
        return Err(ApiError::media_download_failed());
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&path, fs::Permissions::from_mode(0o700))
            .map_err(|_| ApiError::media_download_failed())?;
    }
    Ok(path)
}

fn valid_hash(hash: &str) -> bool {
    hash.len() == 64
        && hash
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

fn entry_name(account: &str, asset: &str, hash: &str) -> Option<String> {
    if validate_room_id(account).is_err() || validate_room_id(asset).is_err() || !valid_hash(hash) {
        return None;
    }
    Some(format!(
        "{}-{}-{hash}.cache",
        account.to_ascii_lowercase(),
        asset.to_ascii_lowercase()
    ))
}

fn is_cache_entry(name: &str) -> bool {
    let Some(stem) = name.strip_suffix(".cache") else {
        return false;
    };
    if stem.len() != 138 || !stem.is_ascii() || &stem[36..37] != "-" || &stem[73..74] != "-" {
        return false;
    }
    entry_name(&stem[..36], &stem[37..73], &stem[74..]).is_some()
}

fn partial_base(name: &str) -> Option<String> {
    let stem = name.strip_suffix(".partial")?;
    let (base, stamp) = stem.rsplit_once(".cache.")?;
    if stamp.is_empty() || !stamp.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let base = format!("{base}.cache");
    is_cache_entry(&base).then_some(base)
}

fn digest_matches(hasher: Sha256, hash: &str) -> bool {
    let digest = hasher.finalize();
    digest
        .iter()
        .zip(hash.as_bytes().chunks_exact(2))
        .all(|(byte, pair)| {
            const HEX: &[u8; 16] = b"0123456789abcdef";
            pair[0] == HEX[(byte >> 4) as usize] && pair[1] == HEX[(byte & 15) as usize]
        })
}

pub(crate) fn copy_cached(
    app: &AppHandle,
    account: &str,
    asset: &str,
    hash: &str,
    size: u64,
    output: &mut File,
    cancelled: impl Fn() -> bool,
) -> Result<bool, ApiError> {
    if size > MAX_ENTRY_BYTES {
        return Ok(false);
    }
    let Some(name) = entry_name(account, asset, hash) else {
        return Ok(false);
    };
    let Ok(_lock) = generation().lock() else {
        return Ok(false);
    };
    let Ok(directory) = directory(app) else {
        return Ok(false);
    };
    let path = directory.join(name);
    let valid = (|| -> std::io::Result<bool> {
        let metadata = fs::symlink_metadata(&path)?;
        if !metadata.is_file() || metadata.len() != size {
            return Ok(false);
        }
        let mut file = File::open(&path)?;
        let mut hasher = Sha256::new();
        let mut buffer = [0_u8; 64 * 1024];
        let mut copied = 0_u64;
        loop {
            if cancelled() {
                return Ok(false);
            }
            let count = file.read(&mut buffer)?;
            if count == 0 {
                break;
            }
            copied += count as u64;
            if copied > size {
                return Ok(false);
            }
            output.write_all(&buffer[..count])?;
            hasher.update(&buffer[..count]);
        }
        Ok(copied == size && digest_matches(hasher, hash))
    })()
    .unwrap_or(false);
    if !valid {
        // Never let a partial or corrupt cache entry become a published download.
        output
            .set_len(0)
            .map_err(|_| ApiError::media_download_failed())?;
        output
            .seek(SeekFrom::Start(0))
            .map_err(|_| ApiError::media_download_failed())?;
        if !cancelled() {
            let _ = fs::remove_file(path);
        }
    }
    Ok(valid)
}

pub(crate) fn store_cached(
    app: &AppHandle,
    account: &str,
    asset: &str,
    hash: &str,
    size: u64,
    source: &Path,
    expected_generation: Option<u64>,
) -> bool {
    if size > MAX_ENTRY_BYTES {
        return false;
    }
    let Some(name) = entry_name(account, asset, hash) else {
        return false;
    };
    let Ok(lock) = generation().lock() else {
        return false;
    };
    if Some(*lock) != expected_generation {
        return false;
    }
    let Ok(directory) = directory(app) else {
        return false;
    };
    let result = (|| -> std::io::Result<bool> {
        let mut entries = Vec::new();
        let mut total = 0_u64;
        for item in fs::read_dir(&directory)? {
            let item = item?;
            let item_name = item.file_name();
            let Some(item_name) = item_name.to_str() else {
                continue;
            };
            if partial_base(item_name).is_some() {
                fs::remove_file(item.path())?;
                continue;
            }
            if !is_cache_entry(item_name) {
                continue;
            }
            let metadata = fs::symlink_metadata(item.path())?;
            if !metadata.is_file() {
                continue;
            }
            if item_name == name {
                fs::remove_file(item.path())?;
                continue;
            }
            total = total.saturating_add(metadata.len());
            entries.push((
                metadata.modified().unwrap_or(UNIX_EPOCH),
                item.path(),
                metadata.len(),
            ));
        }
        entries.sort_by_key(|entry| entry.0);
        for (_, path, bytes) in entries {
            if total.saturating_add(size) <= MAX_CACHE_BYTES {
                break;
            }
            fs::remove_file(path)?;
            total = total.saturating_sub(bytes);
        }
        if total.saturating_add(size) > MAX_CACHE_BYTES {
            return Ok(false);
        }
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let temporary = directory.join(format!("{name}.{stamp}.partial"));
        let mut output = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)?;
        let copied = (|| -> std::io::Result<bool> {
            let mut input = File::open(source)?;
            let mut hasher = Sha256::new();
            let mut buffer = [0_u8; 64 * 1024];
            let mut count = 0_u64;
            loop {
                let bytes = input.read(&mut buffer)?;
                if bytes == 0 {
                    break;
                }
                count = count.saturating_add(bytes as u64);
                if count > size {
                    return Ok(false);
                }
                output.write_all(&buffer[..bytes])?;
                hasher.update(&buffer[..bytes]);
            }
            output.sync_all()?;
            Ok(count == size && digest_matches(hasher, hash))
        })();
        drop(output);
        let destination = directory.join(name);
        if matches!(copied, Ok(true)) && fs::rename(&temporary, destination).is_ok() {
            return Ok(true);
        }
        let _ = fs::remove_file(temporary);
        Ok(false)
    })();
    result.unwrap_or(false)
}

fn clear_cache(
    app: &AppHandle,
    expected_account_id: String,
    asset_id: Option<String>,
) -> Result<(), ApiError> {
    validate_room_id(&expected_account_id)
        .map_err(|_| ApiError::validation("Account identifier is invalid."))?;
    if let Some(id) = &asset_id {
        validate_room_id(id).map_err(|_| ApiError::validation("Media identifier is invalid."))?;
    }
    let account = expected_account_id.to_ascii_lowercase();
    let prefix = match asset_id {
        Some(id) => format!("{account}-{}-", id.to_ascii_lowercase()),
        None => format!("{account}-"),
    };
    let mut lock = generation()
        .lock()
        .map_err(|_| ApiError::media_download_failed())?;
    *lock = lock.wrapping_add(1);
    let directory = directory(app)?;
    let entries = fs::read_dir(directory).map_err(|_| ApiError::media_download_failed())?;
    for item in entries {
        let item = item.map_err(|_| ApiError::media_download_failed())?;
        let name = item.file_name();
        let Some(name) = name.to_str() else { continue };
        let base = partial_base(name).unwrap_or_else(|| name.to_owned());
        if is_cache_entry(&base) && base.starts_with(&prefix) {
            fs::remove_file(item.path()).map_err(|_| ApiError::media_download_failed())?;
        }
    }
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_clear_media_download_cache(
    app: AppHandle,
    expected_account_id: String,
    asset_id: Option<String>,
) -> Result<(), ApiError> {
    tokio::task::spawn_blocking(move || clear_cache(&app, expected_account_id, asset_id))
        .await
        .map_err(|_| ApiError::media_download_failed())?
}
