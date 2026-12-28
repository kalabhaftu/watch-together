use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, LogicalSize, Manager, PhysicalPosition, WebviewWindow, Window, WindowEvent,
};

const STATE_FILE: &str = "window-state-v1.json";
const SAVE_DELAY: Duration = Duration::from_millis(600);
const MAX_FILE_BYTES: u64 = 4096;
// Match the main window's minimum size in tauri.conf.json.
const MIN_WIDTH: f64 = 960.0;
const MIN_HEIGHT: f64 = 640.0;
static TEMP_SEQUENCE: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct WindowBounds {
    x: i32,
    y: i32,
    // Client dimensions are logical pixels; the outer position is physical.
    width: f64,
    height: f64,
}

#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct SavedWindowState {
    version: u8,
    bounds: WindowBounds,
    maximized: bool,
}

impl SavedWindowState {
    fn valid(self) -> bool {
        self.version == 1
            && self.bounds.width.is_finite()
            && self.bounds.height.is_finite()
            && (MIN_WIDTH..=8192.0).contains(&self.bounds.width)
            && (MIN_HEIGHT..=8192.0).contains(&self.bounds.height)
    }
}

#[derive(Default)]
struct RuntimeState {
    path: Option<PathBuf>,
    saved: Option<SavedWindowState>,
    generation: u64,
}

#[derive(Default)]
pub(crate) struct WindowStateRuntime {
    inner: Arc<Mutex<RuntimeState>>,
}

fn read_state(path: &Path) -> Option<SavedWindowState> {
    let metadata = fs::symlink_metadata(path).ok()?;
    if !metadata.is_file() || metadata.len() > MAX_FILE_BYTES {
        return None;
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .ok()?
        .take(MAX_FILE_BYTES + 1)
        .read_to_end(&mut bytes)
        .ok()?;
    if bytes.len() as u64 > MAX_FILE_BYTES {
        return None;
    }
    serde_json::from_slice::<SavedWindowState>(&bytes)
        .ok()
        .filter(|state| state.valid())
}

fn write_state(path: &Path, state: SavedWindowState) -> std::io::Result<()> {
    let parent = path
        .parent()
        .ok_or_else(|| std::io::Error::other("missing state directory"))?;
    fs::create_dir_all(parent)?;
    let temp = parent.join(format!(
        "window-state-{}-{}.tmp",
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
        let bytes = serde_json::to_vec(&state).map_err(std::io::Error::other)?;
        file.write_all(&bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temp, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result
}

fn capture(window: &WebviewWindow) -> Option<(bool, Option<WindowBounds>)> {
    if window.is_minimized().ok()? || window.is_fullscreen().ok()? {
        return None;
    }
    let maximized = window.is_maximized().ok()?;
    if maximized {
        return Some((true, None));
    }
    let position = window.outer_position().ok()?;
    let size = window.inner_size().ok()?;
    let scale = window.scale_factor().ok()?;
    if !scale.is_finite() || scale <= 0.0 {
        return None;
    }
    let bounds = WindowBounds {
        x: position.x,
        y: position.y,
        width: f64::from(size.width) / scale,
        height: f64::from(size.height) / scale,
    };
    SavedWindowState {
        version: 1,
        bounds,
        maximized: false,
    }
    .valid()
    .then_some((false, Some(bounds)))
}

// Keep the title bar reachable when monitors or DPI settings have changed.
fn restore_bounds(window: &WebviewWindow, bounds: WindowBounds) -> Option<WindowBounds> {
    let monitors = window.available_monitors().ok()?;
    let contains_origin = |monitor: &tauri::Monitor| {
        let area = monitor.work_area();
        let x = i64::from(bounds.x) - i64::from(area.position.x);
        let y = i64::from(bounds.y) - i64::from(area.position.y);
        x >= 0 && y >= 0 && x < i64::from(area.size.width) && y < i64::from(area.size.height)
    };
    let existing = monitors.iter().find(|monitor| contains_origin(monitor));
    let primary = if existing.is_none() {
        window.primary_monitor().ok().flatten()
    } else {
        None
    };
    let monitor = existing.or(primary.as_ref()).or_else(|| monitors.first())?;
    let scale = monitor.scale_factor();
    if !scale.is_finite() || scale <= 0.0 {
        return None;
    }
    let area = monitor.work_area();
    if area.size.width == 0 || area.size.height == 0 {
        return None;
    }
    // Reserve space for native decorations. Small monitors may be below the
    // configured minimum, in which case keep the top-left corner accessible.
    let width = bounds
        .width
        .min((f64::from(area.size.width) / scale - 32.0).max(MIN_WIDTH));
    let height = bounds
        .height
        .min((f64::from(area.size.height) / scale - 32.0).max(MIN_HEIGHT));
    let outer_width = ((width + 32.0) * scale).ceil() as i64;
    let outer_height = ((height + 32.0) * scale).ceil() as i64;
    let left = i64::from(area.position.x);
    let top = i64::from(area.position.y);
    let available_x = (i64::from(area.size.width) - outer_width).max(0);
    let available_y = (i64::from(area.size.height) - outer_height).max(0);
    let x = if existing.is_some() {
        (i64::from(bounds.x) - left).clamp(0, available_x)
    } else {
        available_x / 2
    };
    let y = if existing.is_some() {
        (i64::from(bounds.y) - top).clamp(0, available_y)
    } else {
        available_y / 2
    };
    Some(WindowBounds {
        x: (left + x).try_into().ok()?,
        y: (top + y).try_into().ok()?,
        width,
        height,
    })
}

/// Call from Tauri setup after registering WindowStateRuntime.
pub(crate) fn restore(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let runtime = app.state::<WindowStateRuntime>();
    let path = app
        .path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join(STATE_FILE));
    let stored = path.as_deref().and_then(read_state);
    let restored = stored.and_then(|state| {
        restore_bounds(&window, state.bounds).map(|bounds| SavedWindowState { bounds, ..state })
    });
    {
        let mut state = runtime
            .inner
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        state.path = path;
        state.saved = restored;
    }
    if let Some(state) = restored {
        let _ = window.set_position(PhysicalPosition::new(state.bounds.x, state.bounds.y));
        let _ = window.set_size(LogicalSize::new(state.bounds.width, state.bounds.height));
        if state.maximized {
            let _ = window.maximize();
        }
    } else if let Some((false, Some(bounds))) = capture(&window) {
        runtime
            .inner
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .saved = Some(SavedWindowState {
            version: 1,
            bounds,
            maximized: false,
        });
    }
}

fn save_snapshot(window: &WebviewWindow, inner: &Mutex<RuntimeState>, generation: u64) {
    let Some((maximized, bounds)) = capture(window) else {
        return;
    };
    let mut state = inner.lock().unwrap_or_else(|error| error.into_inner());
    if state.generation != generation {
        return;
    }
    let Some(bounds) = bounds.or_else(|| state.saved.map(|saved| saved.bounds)) else {
        return;
    };
    let saved = SavedWindowState {
        version: 1,
        bounds,
        maximized,
    };
    state.saved = Some(saved);
    if let Some(path) = &state.path {
        if write_state(path, saved).is_err() {
            eprintln!("Could not save desktop window state.");
        }
    }
}

/// Call before handling the main window's CloseRequested event.
pub(crate) fn on_window_event(window: &Window, event: &WindowEvent) {
    if window.label() != "main"
        || !matches!(
            event,
            WindowEvent::Moved(_)
                | WindowEvent::Resized(_)
                | WindowEvent::ScaleFactorChanged { .. }
                | WindowEvent::CloseRequested { .. }
        )
    {
        return;
    }
    let app = window.app_handle();
    let Some(runtime) = app.try_state::<WindowStateRuntime>() else {
        return;
    };
    let Some(webview) = app.get_webview_window("main") else {
        return;
    };
    let inner = Arc::clone(&runtime.inner);
    let generation = {
        let mut state = inner.lock().unwrap_or_else(|error| error.into_inner());
        if state.path.is_none() {
            return;
        }
        state.generation = state.generation.wrapping_add(1);
        state.generation
    };
    if matches!(event, WindowEvent::CloseRequested { .. }) {
        save_snapshot(&webview, &inner, generation);
        return;
    }
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(SAVE_DELAY).await;
        save_snapshot(&webview, &inner, generation);
    });
}
