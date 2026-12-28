use std::sync::Mutex;

use crate::ApiError;
use tokio::sync::watch;

#[derive(Default)]
pub(crate) struct BridgeState {
    slot: Mutex<Slot>,
}

#[derive(Default)]
struct Slot {
    generation: u64,
    active: Option<Active>,
}

struct Active {
    room: String,
    session: String,
    stop: watch::Sender<bool>,
}

impl BridgeState {
    pub(crate) fn revoke(&self) {
        if let Ok(mut slot) = self.slot.lock() {
            slot.generation = slot.generation.wrapping_add(1);
            if let Some(active) = slot.active.take() {
                let _ = active.stop.send(true);
            }
        }
    }

    pub(super) fn begin(
        &self,
        room: &str,
        session: &str,
    ) -> Result<(u64, watch::Receiver<bool>), ApiError> {
        let mut slot = self.slot.lock().map_err(|_| ApiError::response())?;
        if let Some(active) = slot.active.take() {
            let _ = active.stop.send(true);
        }
        slot.generation = slot.generation.wrapping_add(1);
        let (stop, receiver) = watch::channel(false);
        slot.active = Some(Active {
            room: room.to_owned(),
            session: session.to_owned(),
            stop,
        });
        Ok((slot.generation, receiver))
    }

    pub(super) fn ensure_current(&self, generation: u64) -> Result<(), ApiError> {
        let slot = self.slot.lock().map_err(|_| ApiError::response())?;
        if slot.generation != generation || slot.active.is_none() {
            return Err(ApiError::validation(
                "Shared browser connection was cancelled.",
            ));
        }
        Ok(())
    }

    pub(super) fn stop_sender(&self, generation: u64) -> Result<watch::Sender<bool>, ApiError> {
        let slot = self.slot.lock().map_err(|_| ApiError::response())?;
        if slot.generation != generation {
            return Err(ApiError::validation(
                "Shared browser connection was cancelled.",
            ));
        }
        slot.active
            .as_ref()
            .map(|a| a.stop.clone())
            .ok_or_else(ApiError::response)
    }

    pub(super) fn end(&self, generation: u64) {
        if let Ok(mut slot) = self.slot.lock() {
            if slot.generation == generation {
                if let Some(active) = slot.active.take() {
                    let _ = active.stop.send(true);
                }
                slot.generation = slot.generation.wrapping_add(1);
            }
        }
    }

    pub(super) fn close(&self, room: &str, session: &str) {
        if let Ok(mut slot) = self.slot.lock() {
            if slot.active.as_ref().is_some_and(|a| {
                a.room.eq_ignore_ascii_case(room) && a.session.eq_ignore_ascii_case(session)
            }) {
                if let Some(active) = slot.active.take() {
                    let _ = active.stop.send(true);
                }
                slot.generation = slot.generation.wrapping_add(1);
            }
        }
    }
}
