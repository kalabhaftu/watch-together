use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc,
    },
    thread::{self, JoinHandle},
    time::Duration,
};

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use windows::Win32::UI::{
    Input::KeyboardAndMouse::{
        GetAsyncKeyState, RegisterHotKey, UnregisterHotKey, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT,
        VK_CONTROL, VK_SHIFT, VK_SPACE,
    },
    WindowsAndMessaging::{PeekMessageW, MSG, PM_REMOVE, WM_HOTKEY},
};

const HOTKEY_ID: i32 = 0x5741;
const POLL_INTERVAL: Duration = Duration::from_millis(10);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PushToTalkEvent {
    pressed: bool,
    session_id: String,
}

pub(super) struct Worker {
    session_id: String,
    stopping: Arc<AtomicBool>,
    thread: JoinHandle<()>,
}

struct RegisteredHotkey;

impl Drop for RegisteredHotkey {
    fn drop(&mut self) {
        // Registration and removal must both happen on the owning thread.
        let _ = unsafe { UnregisterHotKey(None, HOTKEY_ID) };
    }
}

impl Worker {
    pub(super) fn start(app: AppHandle, session_id: String) -> Result<Self, String> {
        let stopping = Arc::new(AtomicBool::new(false));
        let worker_stopping = Arc::clone(&stopping);
        let worker_session_id = session_id.clone();
        let (ready_tx, ready_rx) = mpsc::sync_channel(1);
        let thread = thread::Builder::new()
            .name("watch-global-push-to-talk".into())
            .spawn(move || run(app, worker_session_id, worker_stopping, ready_tx))
            .map_err(|_| "Could not start the global shortcut listener.".to_owned())?;
        match ready_rx.recv_timeout(Duration::from_secs(3)) {
            Ok(Ok(())) => Ok(Self {
                session_id,
                stopping,
                thread,
            }),
            Ok(Err(message)) => {
                let _ = thread.join();
                Err(message)
            }
            Err(_) => {
                stopping.store(true, Ordering::Release);
                // The worker will unregister as soon as startup returns.
                Err("The global shortcut listener did not start.".into())
            }
        }
    }

    pub(super) fn is_finished(&self) -> bool {
        self.thread.is_finished()
    }

    pub(super) fn session_id(&self) -> &str {
        &self.session_id
    }

    pub(super) fn stop(self) {
        self.stopping.store(true, Ordering::Release);
        let _ = self.thread.join();
    }
}

fn emit_pressed(app: &AppHandle, session_id: &str, pressed: bool) -> bool {
    app.emit(
        "desktop-global-ptt",
        PushToTalkEvent {
            pressed,
            session_id: session_id.to_owned(),
        },
    )
    .is_ok()
}

fn chord_is_down() -> bool {
    // Query only the registered chord while it is active. No keyboard hook or
    // arbitrary key data is collected. An inaccessible input desktop reads as up.
    [VK_CONTROL, VK_SHIFT, VK_SPACE].iter().all(|key| {
        let state = unsafe { GetAsyncKeyState(i32::from(key.0)) };
        state < 0
    })
}

fn run(
    app: AppHandle,
    session_id: String,
    stopping: Arc<AtomicBool>,
    ready: mpsc::SyncSender<Result<(), String>>,
) {
    let mut message = MSG::default();
    // Ensure the dedicated thread has a message queue before registering.
    let _ = unsafe { PeekMessageW(&mut message, None, WM_HOTKEY, WM_HOTKEY, PM_REMOVE) };
    if unsafe {
        RegisterHotKey(
            None,
            HOTKEY_ID,
            MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT,
            u32::from(VK_SPACE.0),
        )
    }
    .is_err()
    {
        let _ = ready.send(Err(
            "Ctrl+Shift+Space could not be registered. Another application may be using it.".into(),
        ));
        return;
    }
    let _registration = RegisteredHotkey;
    if ready.send(Ok(())).is_err() {
        return;
    }

    let mut pressed = false;
    while !stopping.load(Ordering::Acquire) {
        while unsafe { PeekMessageW(&mut message, None, WM_HOTKEY, WM_HOTKEY, PM_REMOVE) }.as_bool()
        {
            if message.wParam.0 == HOTKEY_ID as usize && !pressed {
                pressed = true;
                if !emit_pressed(&app, &session_id, true) {
                    stopping.store(true, Ordering::Release);
                    break;
                }
            }
        }
        if pressed && !chord_is_down() {
            pressed = false;
            if !emit_pressed(&app, &session_id, false) {
                break;
            }
        }
        thread::sleep(POLL_INTERVAL);
    }
    // Always reset the UI state before releasing the registration.
    let _ = emit_pressed(&app, &session_id, false);
}
