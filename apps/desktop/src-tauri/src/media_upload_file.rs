use std::{
    collections::HashMap,
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use sha2::{Digest, Sha256};

use crate::media_library_response::{
    is_supported_file_name, MediaUploadPart, MAX_MEDIA_ASSET_BYTES, MEDIA_UPLOAD_PART_BYTES,
};
use crate::validation::validate_room_id;
use crate::ApiError;

const MAX_PATH_UTF16_UNITS: usize = 32_767;
const DROPPED_PATH_TTL: Duration = Duration::from_secs(5 * 60);
const PREPARED_FILE_TTL: Duration = Duration::from_secs(4 * 60);
const MAX_AUTHORIZED_DROPPED_PATHS: usize = 16;
const CONTENT_FINGERPRINT_DOMAIN: &str = "watch-media-content-v1";

#[derive(Clone, Debug)]
pub(crate) struct PreparedMediaFile {
    pub(crate) canonical_path: PathBuf,
    pub(crate) account_id: String,
    pub(crate) file_name: String,
    pub(crate) file_size_bytes: u64,
    pub(crate) sha256: String,
    pub(crate) client_upload_id: String,
    pub(crate) parts: Vec<MediaUploadPart>,
}

pub(crate) struct OpenMediaFile {
    pub(crate) file: File,
    pub(crate) canonical_path: PathBuf,
    pub(crate) file_name: String,
    pub(crate) file_size_bytes: u64,
}

struct DroppedPathEntry {
    dropped_at: Instant,
    prepared: Option<CachedPreparation>,
}

struct CachedPreparation {
    prepared_at: Instant,
    media: PreparedMediaFile,
}

#[derive(Clone, Default)]
pub(crate) struct MediaUploadDropState {
    paths: Arc<Mutex<HashMap<PathBuf, DroppedPathEntry>>>,
}

impl MediaUploadDropState {
    pub(crate) fn remember_dropped_paths(&self, dropped_paths: &[PathBuf]) {
        let accepted_paths = dropped_paths
            .iter()
            .take(MAX_AUTHORIZED_DROPPED_PATHS)
            .filter_map(|path| {
                let is_supported = path
                    .file_name()
                    .and_then(|name| name.to_str())
                    .is_some_and(is_supported_file_name);
                if !is_supported {
                    return None;
                }
                let canonical_path = std::fs::canonicalize(path).ok()?;
                let metadata = std::fs::metadata(&canonical_path).ok()?;
                metadata.is_file().then_some(canonical_path)
            })
            .collect::<Vec<_>>();
        let Ok(mut paths) = self.paths.lock() else {
            return;
        };
        let now = Instant::now();
        expire_paths(&mut paths, now);
        for path in accepted_paths {
            paths
                .entry(path)
                .and_modify(|entry| entry.dropped_at = now)
                .or_insert(DroppedPathEntry {
                    dropped_at: now,
                    prepared: None,
                });
        }
        while paths.len() > MAX_AUTHORIZED_DROPPED_PATHS {
            let oldest = paths
                .iter()
                .min_by_key(|(_, entry)| entry.dropped_at)
                .map(|(path, _)| path.clone());
            let Some(oldest) = oldest else {
                break;
            };
            paths.remove(&oldest);
        }
    }

    fn authorize_path(&self, canonical_path: &Path) -> Result<(), ApiError> {
        let mut paths = self.paths.lock().map_err(|_| drop_path_error())?;
        let now = Instant::now();
        expire_paths(&mut paths, now);
        if let Some(entry) = paths.get_mut(canonical_path) {
            entry.dropped_at = now;
            Ok(())
        } else {
            Err(drop_path_error())
        }
    }

    fn save_preparation(&self, prepared: PreparedMediaFile) -> Result<(), ApiError> {
        let mut paths = self.paths.lock().map_err(|_| drop_path_error())?;
        expire_paths(&mut paths, Instant::now());
        let entry = paths
            .get_mut(&prepared.canonical_path)
            .ok_or_else(drop_path_error)?;
        let now = Instant::now();
        entry.dropped_at = now;
        entry.prepared = Some(CachedPreparation {
            prepared_at: now,
            media: prepared,
        });
        Ok(())
    }

    pub(crate) fn prepared_by_client_upload_id(
        &self,
        client_upload_id: &str,
    ) -> Result<PreparedMediaFile, ApiError> {
        let mut paths = self.paths.lock().map_err(|_| drop_path_error())?;
        let now = Instant::now();
        expire_paths(&mut paths, now);
        for entry in paths.values_mut() {
            let is_expired = entry
                .prepared
                .as_ref()
                .is_some_and(|cached| now.duration_since(cached.prepared_at) >= PREPARED_FILE_TTL);
            if is_expired {
                entry.prepared = None;
                continue;
            }
            if let Some(prepared) = entry.prepared.as_ref().map(|cached| &cached.media) {
                if prepared.client_upload_id == client_upload_id.to_ascii_lowercase() {
                    return Ok(prepared.clone());
                }
            }
        }
        Err(ApiError::validation(
            "Drop the video into Watch again to prepare its upload.",
        ))
    }

    pub(crate) fn prepared_file(&self, path: &str) -> Result<PreparedMediaFile, ApiError> {
        let canonical_path = canonical_dropped_path(path)?;
        self.authorize_path(&canonical_path)?;
        let mut paths = self.paths.lock().map_err(|_| drop_path_error())?;
        let now = Instant::now();
        expire_paths(&mut paths, now);
        let entry = paths.get_mut(&canonical_path).ok_or_else(drop_path_error)?;
        let is_expired = entry
            .prepared
            .as_ref()
            .is_some_and(|cached| now.duration_since(cached.prepared_at) >= PREPARED_FILE_TTL);
        if is_expired {
            entry.prepared = None;
        }
        entry
            .prepared
            .as_ref()
            .map(|cached| cached.media.clone())
            .ok_or_else(|| {
                ApiError::validation("Drop the video into Watch again to prepare its upload.")
            })
    }
}

pub(crate) fn prepare_dropped_media_file(
    path: &str,
    account_id: &str,
    state: &MediaUploadDropState,
) -> Result<PreparedMediaFile, ApiError> {
    validate_room_id(account_id)
        .map_err(|_| ApiError::validation("Account identifier is invalid."))?;
    let mut media = open_dropped_media_file(path, state)?;
    let mut parts =
        Vec::with_capacity(media.file_size_bytes.div_ceil(MEDIA_UPLOAD_PART_BYTES) as usize);
    let mut full_hash = Sha256::new();
    let mut offset = 0_u64;
    let part_count = media.file_size_bytes.div_ceil(MEDIA_UPLOAD_PART_BYTES);
    for part_number in 0..part_count {
        let size_bytes = (media.file_size_bytes - offset).min(MEDIA_UPLOAD_PART_BYTES);
        let bytes = read_media_part(&mut media.file, size_bytes)?;
        full_hash.update(&bytes);
        parts.push(MediaUploadPart {
            part_number,
            size_bytes,
            sha256: sha256_hex(&bytes),
        });
        offset += size_bytes;
        state.authorize_path(&media.canonical_path)?;
    }
    ensure_media_file_size(&media.file, media.file_size_bytes)?;
    let digest = full_hash.finalize();
    let sha256 = digest_hex(&digest);
    let client_upload_id = derive_upload_uuid_v8(
        &account_id.to_ascii_lowercase(),
        &media.file_name,
        media.file_size_bytes,
        &parts,
    );
    let prepared = PreparedMediaFile {
        canonical_path: media.canonical_path,
        account_id: account_id.to_ascii_lowercase(),
        file_name: media.file_name,
        file_size_bytes: media.file_size_bytes,
        sha256,
        client_upload_id,
        parts,
    };
    state.save_preparation(prepared.clone())?;
    Ok(prepared)
}

pub(crate) fn open_dropped_media_file(
    path: &str,
    state: &MediaUploadDropState,
) -> Result<OpenMediaFile, ApiError> {
    let provided_path = Path::new(path);
    if path.is_empty()
        || path.encode_utf16().count() > MAX_PATH_UTF16_UNITS
        || path.contains('\0')
        || !provided_path.is_absolute()
    {
        return Err(ApiError::validation("Drop an accessible video file."));
    }
    let file_name = provided_path
        .file_name()
        .and_then(|name| name.to_str())
        .filter(|name| is_supported_file_name(name))
        .ok_or_else(|| ApiError::validation("Choose an MP4, M4V, MOV, WebM, or MKV video."))?
        .to_owned();
    let canonical_path = canonical_dropped_path(path)?;
    state.authorize_path(&canonical_path)?;
    let file = File::open(&canonical_path)
        .map_err(|_| ApiError::validation("The dropped video file could not be opened."))?;
    let metadata = file
        .metadata()
        .map_err(|_| ApiError::validation("The dropped video file could not be inspected."))?;
    if !metadata.is_file() {
        return Err(ApiError::validation("Drop a regular video file."));
    }
    let file_size_bytes = metadata.len();
    if !(1..=MAX_MEDIA_ASSET_BYTES).contains(&file_size_bytes) {
        return Err(ApiError::validation(
            "Video files must be between 1 byte and 2 GiB.",
        ));
    }
    Ok(OpenMediaFile {
        file,
        canonical_path,
        file_name,
        file_size_bytes,
    })
}

pub(crate) fn read_media_part(file: &mut File, size_bytes: u64) -> Result<Vec<u8>, ApiError> {
    let size = usize::try_from(size_bytes).map_err(|_| ApiError::response())?;
    let mut bytes = vec![0; size];
    file.read_exact(&mut bytes).map_err(|_| {
        ApiError::validation("The selected video file changed or could not be read.")
    })?;
    Ok(bytes)
}

pub(crate) fn seek_to_media_part(file: &mut File, part_number: u64) -> Result<(), ApiError> {
    let offset = part_number
        .checked_mul(MEDIA_UPLOAD_PART_BYTES)
        .ok_or_else(ApiError::response)?;
    file.seek(SeekFrom::Start(offset))
        .map(|_| ())
        .map_err(|_| ApiError::validation("The selected video file could not be read."))
}

pub(crate) fn ensure_media_file_size(file: &File, expected_size: u64) -> Result<(), ApiError> {
    let metadata = file
        .metadata()
        .map_err(|_| ApiError::validation("The selected video file could not be inspected."))?;
    if !metadata.is_file() || metadata.len() != expected_size {
        return Err(ApiError::validation(
            "The selected video file changed while the upload was running.",
        ));
    }
    Ok(())
}

pub(crate) fn sha256_hex(bytes: &[u8]) -> String {
    digest_hex(&Sha256::digest(bytes))
}

fn digest_hex(digest: &[u8]) -> String {
    use std::fmt::Write as _;

    let mut encoded = String::with_capacity(digest.len() * 2);
    for byte in digest {
        write!(&mut encoded, "{byte:02x}").expect("writing to a String cannot fail");
    }
    encoded
}

fn canonical_dropped_path(path: &str) -> Result<PathBuf, ApiError> {
    let provided_path = Path::new(path);
    if path.is_empty()
        || path.encode_utf16().count() > MAX_PATH_UTF16_UNITS
        || path.contains('\0')
        || !provided_path.is_absolute()
    {
        return Err(ApiError::validation("Drop an accessible video file."));
    }
    std::fs::canonicalize(provided_path)
        .map_err(|_| ApiError::validation("The dropped video file is unavailable."))
}

fn derive_upload_uuid_v8(
    account_id: &str,
    file_name: &str,
    file_size_bytes: u64,
    parts: &[MediaUploadPart],
) -> String {
    let mut fingerprint_fields = Vec::with_capacity(5 + parts.len());
    fingerprint_fields.push(CONTENT_FINGERPRINT_DOMAIN.to_owned());
    fingerprint_fields.push(account_id.to_ascii_lowercase());
    fingerprint_fields.push(file_name.to_owned());
    fingerprint_fields.push(file_size_bytes.to_string());
    fingerprint_fields.push(parts.len().to_string());
    fingerprint_fields.extend(parts.iter().map(|part| {
        format!(
            "{}:{}:{}",
            part.part_number,
            part.size_bytes,
            part.sha256.to_ascii_lowercase()
        )
    }));

    let mut hasher = Sha256::new();
    hasher.update(fingerprint_fields.join("\0").as_bytes());
    let digest = hasher.finalize();
    let mut uuid = [0_u8; 16];
    uuid.copy_from_slice(&digest[..16]);
    uuid[6] = (uuid[6] & 0x0f) | 0x80;
    uuid[8] = (uuid[8] & 0x3f) | 0x80;
    let mut hex = String::with_capacity(32);
    for byte in uuid {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{byte:02x}");
    }
    format!(
        "{}-{}-{}-{}-{}",
        &hex[..8],
        &hex[8..12],
        &hex[12..16],
        &hex[16..20],
        &hex[20..]
    )
}

fn expire_paths(paths: &mut HashMap<PathBuf, DroppedPathEntry>, now: Instant) {
    paths.retain(|_, entry| now.duration_since(entry.dropped_at) < DROPPED_PATH_TTL);
}

fn drop_path_error() -> ApiError {
    ApiError::validation("Drop the video file into Watch before uploading.")
}
