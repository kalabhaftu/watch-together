use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    path::Path,
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const FILE_NAME: &str = "launch-behavior-v1.json";
const MAX_BYTES: u64 = 1024;
static WRITE_LOCK: Mutex<()> = Mutex::new(());
static TEMP_SEQUENCE: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Copy, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum LaunchBehavior {
    #[default]
    Visible,
    Tray,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Preference {
    version: u8,
    behavior: LaunchBehavior,
}

fn preference_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join(FILE_NAME))
        .map_err(|_| "The desktop configuration directory is unavailable.".into())
}

fn read_preference(path: &Path) -> Result<LaunchBehavior, String> {
    let metadata = match fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Ok(LaunchBehavior::Visible)
        }
        Err(_) => return Err("The launch setting could not be read.".into()),
    };
    if !metadata.is_file() || metadata.len() > MAX_BYTES {
        return Err("The launch setting could not be read.".into());
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .and_then(|file| file.take(MAX_BYTES + 1).read_to_end(&mut bytes))
        .map_err(|_| "The launch setting could not be read.".to_owned())?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err("The launch setting could not be read.".into());
    }
    let preference: Preference = serde_json::from_slice(&bytes)
        .map_err(|_| "The launch setting could not be read.".to_owned())?;
    if preference.version != 1 {
        return Err("The launch setting could not be read.".into());
    }
    Ok(preference.behavior)
}

fn save_preference(path: &Path, behavior: LaunchBehavior) -> Result<(), String> {
    let _guard = WRITE_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let save = || -> std::io::Result<()> {
        let parent = path
            .parent()
            .ok_or_else(|| std::io::Error::other("missing config directory"))?;
        fs::create_dir_all(parent)?;
        let temp = parent.join(format!(
            "launch-behavior-{}-{}.tmp",
            std::process::id(),
            TEMP_SEQUENCE.fetch_add(1, Ordering::Relaxed)
        ));
        let mut options = OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = options.open(&temp)?;
        let result = (|| {
            let bytes = serde_json::to_vec(&Preference {
                version: 1,
                behavior,
            })
            .map_err(std::io::Error::other)?;
            file.write_all(&bytes)?;
            file.sync_all()?;
            drop(file);
            fs::rename(&temp, path)
        })();
        if result.is_err() {
            let _ = fs::remove_file(&temp);
        }
        result
    };
    save().map_err(|_| "The launch setting could not be saved.".into())
}

#[tauri::command]
pub(crate) fn desktop_get_launch_behavior(app: AppHandle) -> Result<LaunchBehavior, String> {
    read_preference(&preference_path(&app)?)
}

#[tauri::command]
pub(crate) fn desktop_set_launch_behavior(
    app: AppHandle,
    behavior: LaunchBehavior,
) -> Result<LaunchBehavior, String> {
    save_preference(&preference_path(&app)?, behavior)?;
    Ok(behavior)
}

/// Call after installing the tray and restoring the main window's bounds.
/// An unreadable preference leaves the window visible.
pub(crate) fn apply_on_launch(app: &AppHandle) {
    let behavior = preference_path(app)
        .and_then(|path| read_preference(&path))
        .unwrap_or_default();
    if let Some(window) = app.get_webview_window("main") {
        match behavior {
            LaunchBehavior::Tray => {
                let _ = window.hide();
            }
            LaunchBehavior::Visible => {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
    }
}
