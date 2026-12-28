#[cfg(windows)]
mod windows_toast;

// Windows notification identity is checked on a blocking COM thread. Other
// platforms and unpackaged builds do not offer the system notification setting.
#[tauri::command]
pub(super) async fn desktop_native_notification_available() -> bool {
    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(windows_toast::available)
            .await
            .unwrap_or(false)
    }
    #[cfg(not(windows))]
    false
}

#[tauri::command]
pub(super) async fn desktop_show_native_notification() -> bool {
    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(windows_toast::show)
            .await
            .unwrap_or(false)
    }
    #[cfg(not(windows))]
    false
}
