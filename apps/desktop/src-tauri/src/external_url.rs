#[cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))]
use std::{path::PathBuf, process::Command};

use crate::{validate_media_url, ApiError};

pub(crate) fn open_media_url(value: &str) -> Result<(), ApiError> {
    let url = validate_media_url(value)?;

    #[cfg(target_os = "windows")]
    let opener = std::env::var_os("SystemRoot")
        .map(PathBuf::from)
        .map(|root| root.join("explorer.exe"))
        .ok_or_else(ApiError::external_open)?;
    #[cfg(target_os = "macos")]
    let opener = PathBuf::from("/usr/bin/open");
    #[cfg(target_os = "linux")]
    let opener = PathBuf::from("/usr/bin/xdg-open");
    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    return Err(ApiError::external_open());

    #[cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))]
    Command::new(opener)
        .arg(url)
        .spawn()
        .map(|_| ())
        .map_err(|_| ApiError::external_open())
}

#[tauri::command(rename_all = "camelCase")]
pub(super) fn desktop_open_message_link(source_url: String) -> Result<(), ApiError> {
    if !source_url.starts_with("https://") {
        return Err(ApiError::validation("External links must use HTTPS."));
    }
    open_media_url(&source_url)
}
