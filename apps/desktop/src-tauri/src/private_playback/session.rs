use crate::ApiError;
use std::sync::{
    atomic::{AtomicUsize, Ordering},
    Mutex,
};

const MAX_REQUESTS: usize = 8;

#[derive(Clone)]
pub(super) struct Session {
    pub(super) capability: String,
    pub(super) account_id: String,
    pub(super) asset_id: String,
    pub(super) room_id: Option<String>,
    pub(super) content_type: Option<&'static str>,
    pub(super) size: u64,
    pub(super) has_hls: bool,
    pub(super) is_room_relay: bool,
}

#[derive(Default)]
struct Slot {
    generation: u64,
    session: Option<Session>,
}

#[derive(Default)]
pub(crate) struct PrivatePlaybackState {
    slot: Mutex<Slot>,
    requests: AtomicUsize,
}

impl PrivatePlaybackState {
    pub(crate) fn revoke(&self) {
        if let Ok(mut slot) = self.slot.lock() {
            slot.generation = slot.generation.wrapping_add(1);
            slot.session = None;
        }
    }

    pub(super) fn begin(&self) -> Result<u64, ApiError> {
        let mut slot = self.slot.lock().map_err(|_| ApiError::response())?;
        slot.generation = slot.generation.wrapping_add(1);
        slot.session = None;
        Ok(slot.generation)
    }

    pub(super) fn install(&self, generation: u64, session: Session) -> Result<(), ApiError> {
        let mut slot = self.slot.lock().map_err(|_| ApiError::response())?;
        if slot.generation != generation {
            return Err(ApiError::validation("Playback was cancelled."));
        }
        slot.session = Some(session);
        Ok(())
    }

    pub(super) fn session(&self, capability: &str) -> Result<Session, ApiError> {
        if !valid_capability(capability) {
            return Err(ApiError::response());
        }
        let slot = self.slot.lock().map_err(|_| ApiError::response())?;
        slot.session
            .as_ref()
            .filter(|s| s.capability == capability)
            .cloned()
            .ok_or_else(|| ApiError::validation("Playback has ended."))
    }

    pub(super) fn close(&self, capability: &str) {
        if let Ok(mut slot) = self.slot.lock() {
            if slot
                .session
                .as_ref()
                .is_some_and(|s| s.capability == capability)
            {
                slot.generation = slot.generation.wrapping_add(1);
                slot.session = None;
            }
        }
    }

    pub(crate) fn acquire(&self) -> Option<RequestGuard<'_>> {
        let mut count = self.requests.load(Ordering::Acquire);
        loop {
            if count >= MAX_REQUESTS {
                return None;
            }
            match self.requests.compare_exchange_weak(
                count,
                count + 1,
                Ordering::AcqRel,
                Ordering::Acquire,
            ) {
                Ok(_) => return Some(RequestGuard(&self.requests)),
                Err(actual) => count = actual,
            }
        }
    }
}

pub(crate) struct RequestGuard<'a>(&'a AtomicUsize);
impl Drop for RequestGuard<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::AcqRel);
    }
}

pub(super) fn valid_capability(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
}

#[cfg(windows)]
fn random_bytes() -> Result<[u8; 32], ApiError> {
    #[link(name = "bcrypt")]
    extern "system" {
        fn BCryptGenRandom(
            algorithm: *mut std::ffi::c_void,
            buffer: *mut u8,
            length: u32,
            flags: u32,
        ) -> i32;
    }
    let mut bytes = [0_u8; 32];
    // BCRYPT_USE_SYSTEM_PREFERRED_RNG obtains entropy from the OS.
    let status = unsafe { BCryptGenRandom(std::ptr::null_mut(), bytes.as_mut_ptr(), 32, 2) };
    if status < 0 {
        return Err(ApiError::response());
    }
    Ok(bytes)
}

#[cfg(unix)]
fn random_bytes() -> Result<[u8; 32], ApiError> {
    use std::io::Read;
    let mut bytes = [0_u8; 32];
    std::fs::File::open("/dev/urandom")
        .and_then(|mut file| file.read_exact(&mut bytes))
        .map_err(|_| ApiError::response())?;
    Ok(bytes)
}

#[cfg(not(any(windows, unix)))]
fn random_bytes() -> Result<[u8; 32], ApiError> {
    Err(ApiError::response())
}

pub(super) fn new_capability() -> Result<String, ApiError> {
    use std::fmt::Write;
    let mut capability = String::with_capacity(64);
    for byte in random_bytes()? {
        let _ = write!(&mut capability, "{byte:02x}");
    }
    Ok(capability)
}
