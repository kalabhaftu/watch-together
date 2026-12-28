#[cfg(windows)]
mod windows_hotkey;

use tauri::{AppHandle, State};

/// Owns the registration for as long as the user has enabled global push-to-talk.
#[derive(Default)]
pub(crate) struct GlobalPushToTalk {
    #[cfg(windows)]
    worker: std::sync::Mutex<Option<windows_hotkey::Worker>>,
}

impl GlobalPushToTalk {
    #[cfg(windows)]
    fn start(&self, app: AppHandle, session_id: String) -> Result<(), String> {
        let mut slot = self
            .worker
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if let Some(worker) = slot.as_ref().filter(|worker| !worker.is_finished()) {
            return if worker.session_id() == session_id {
                Ok(())
            } else {
                Err("A different global push-to-talk session is already active.".into())
            };
        }
        if let Some(worker) = slot.take() {
            worker.stop();
        }
        *slot = Some(windows_hotkey::Worker::start(app, session_id)?);
        Ok(())
    }

    /// Also called during application shutdown to release the OS registration.
    pub(crate) fn stop(&self) {
        #[cfg(windows)]
        {
            let mut slot = self
                .worker
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            if let Some(worker) = slot.take() {
                worker.stop();
            }
        }
    }
}

impl Drop for GlobalPushToTalk {
    fn drop(&mut self) {
        self.stop();
    }
}

#[tauri::command]
pub(crate) fn desktop_start_global_ptt(
    app: AppHandle,
    state: State<'_, GlobalPushToTalk>,
    session_id: String,
) -> Result<(), String> {
    if crate::validate_room_id(&session_id).is_err() {
        return Err("The push-to-talk session identifier is invalid.".into());
    }
    #[cfg(windows)]
    {
        state.start(app, session_id)
    }
    #[cfg(not(windows))]
    {
        let _ = (app, state, session_id);
        Err("Global push-to-talk is available on Windows only.".into())
    }
}

#[tauri::command]
pub(crate) fn desktop_stop_global_ptt(state: State<'_, GlobalPushToTalk>) {
    state.stop();
}
