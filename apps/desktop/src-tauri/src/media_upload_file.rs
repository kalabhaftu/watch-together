use std::{
    collections::HashMap,
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant},
};

use sha2::{Digest, Sha256};

use crate::media_library_response::{
    is_supported_file_name, MediaUploadPart, MediaUploadSession, MAX_MEDIA_ASSET_BYTES,
    MEDIA_UPLOAD_PART_BYTES,
};
use crate::ApiError;

const MAX_PATH_UTF16_UNITS: usize = 32_767;
const DROPPED_PATH_TTL: Duration = Duration::from_secs(5 * 60);
const MAX_AUTHORIZED_DROPPED_PATHS: usize = 16;

pub(crate) struct OpenMediaFile {
    pub(crate) file: File,
    pub(crate) file_name: String,
    pub(crate) file_size_bytes: u64,
}

pub(crate) struct MediaFileFingerprints {
    pub(crate) parts: Vec<MediaUploadPart>,
    pub(crate) sha256: String,
}

#[derive(Default)]
pub(crate) struct MediaUploadDropState {
    paths: Mutex<HashMap<PathBuf, Instant>>,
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
        paths.retain(|_, dropped_at| now.duration_since(*dropped_at) < DROPPED_PATH_TTL);
        for path in accepted_paths {
            paths.insert(path, now);
        }
        while paths.len() > MAX_AUTHORIZED_DROPPED_PATHS {
            let oldest = paths
                .iter()
                .min_by_key(|(_, dropped_at)| *dropped_at)
                .map(|(path, _)| path.clone());
            let Some(oldest) = oldest else {
                break;
            };
            paths.remove(&oldest);
        }
    }

    fn authorize_path(&self, canonical_path: &Path) -> Result<(), ApiError> {
        let mut paths = self.paths.lock().map_err(|_| {
            ApiError::validation("Drop the video file into Watch before uploading.")
        })?;
        let now = Instant::now();
        paths.retain(|_, dropped_at| now.duration_since(*dropped_at) < DROPPED_PATH_TTL);
        if paths.contains_key(canonical_path) {
            Ok(())
        } else {
            Err(ApiError::validation(
                "Drop the video file into Watch before uploading.",
            ))
        }
    }
}

pub(crate) fn open_media_file(
    path: &str,
    drop_state: &MediaUploadDropState,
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
    let canonical_path = std::fs::canonicalize(provided_path)
        .map_err(|_| ApiError::validation("The dropped video file is unavailable."))?;
    drop_state.authorize_path(&canonical_path)?;
    let file = File::open(canonical_path)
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
        file_name,
        file_size_bytes,
    })
}

pub(crate) fn fingerprint_file(
    media: &mut OpenMediaFile,
    session: &MediaUploadSession,
) -> Result<MediaFileFingerprints, ApiError> {
    let stored_parts: HashMap<u64, &MediaUploadPart> = session
        .completed_parts
        .iter()
        .map(|part| (part.part_number, part))
        .collect();
    let mut parts = Vec::with_capacity(session.part_count as usize);
    let mut full_hash = Sha256::new();
    let mut offset = 0_u64;
    for part_number in 0..session.part_count {
        let part_size = (session.file_size_bytes - offset).min(MEDIA_UPLOAD_PART_BYTES);
        let bytes = read_part(&mut media.file, part_size)?;
        let sha256 = sha256_hex(&bytes);
        full_hash.update(&bytes);
        if let Some(stored) = stored_parts.get(&part_number) {
            if stored.size_bytes != part_size || stored.sha256 != sha256 {
                return Err(ApiError::validation(
                    "This video does not match the parts already stored for this upload.",
                ));
            }
        }
        parts.push(MediaUploadPart {
            part_number,
            size_bytes: part_size,
            sha256,
        });
        offset += part_size;
    }
    ensure_file_size_unchanged(&mut media.file, session.file_size_bytes)?;
    media
        .file
        .seek(SeekFrom::Start(0))
        .map_err(|_| ApiError::validation("The selected video file could not be read."))?;
    Ok(MediaFileFingerprints {
        parts,
        sha256: format!("{:x}", full_hash.finalize()),
    })
}

pub(crate) fn read_part(file: &mut File, size_bytes: u64) -> Result<Vec<u8>, ApiError> {
    let size = usize::try_from(size_bytes).map_err(|_| ApiError::response())?;
    let mut bytes = vec![0; size];
    file.read_exact(&mut bytes).map_err(|_| {
        ApiError::validation("The selected video file changed or could not be read.")
    })?;
    Ok(bytes)
}

pub(crate) fn ensure_file_size_unchanged(
    file: &mut File,
    expected_size: u64,
) -> Result<(), ApiError> {
    let metadata = file
        .metadata()
        .map_err(|_| ApiError::validation("The selected video file could not be inspected."))?;
    if !metadata.is_file() || metadata.len() != expected_size {
        return Err(ApiError::validation(
            "The selected video file changed while the upload was running.",
        ));
    }
    let mut extra = [0_u8; 1];
    if file
        .read(&mut extra)
        .map_err(|_| ApiError::validation("The selected video file could not be read."))?
        != 0
    {
        return Err(ApiError::validation(
            "The selected video file changed while the upload was running.",
        ));
    }
    Ok(())
}

pub(crate) fn sha256_hex(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
