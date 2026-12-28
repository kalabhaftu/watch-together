use std::{
    ffi::OsStr,
    os::windows::ffi::OsStrExt,
    path::{Path, PathBuf},
};
use windows::{
    core::{GUID, HSTRING, PCWSTR},
    Data::Xml::Dom::XmlDocument,
    Win32::{
        Foundation::PROPERTYKEY,
        System::{
            Com::StructuredStorage::{PropVariantClear, PropVariantToString},
            WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED},
        },
        UI::Shell::PropertiesSystem::{
            IPropertyStore, SHGetPropertyStoreFromParsingName, GPS_DEFAULT,
        },
    },
    UI::Notifications::{
        NotificationSetting, ToastNotification, ToastNotificationManager, ToastNotifier,
    },
};

// Both Tauri's NSIS and WiX templates assign the bundle identifier to the
// Start menu shortcut. Windows requires that identity for desktop toasts.
const APP_ID: &str = "com.watch.desktop";
const APP_USER_MODEL_ID: PROPERTYKEY = PROPERTYKEY {
    fmtid: GUID::from_u128(0x9f4c2855_9f79_4b39_a8d0_e1d42de1d5f3),
    pid: 5,
};
const LINK_TARGET_PATH: PROPERTYKEY = PROPERTYKEY {
    fmtid: GUID::from_u128(0xb9b4b3fc_2b51_4a42_b5d8_324146afcf25),
    pid: 2,
};

struct WinRt;
impl WinRt {
    fn initialize() -> Option<Self> {
        // COM and WinRT objects stay on this blocking thread.
        unsafe { RoInitialize(RO_INIT_MULTITHREADED).ok().map(|_| Self) }
    }
}
impl Drop for WinRt {
    fn drop(&mut self) {
        unsafe { RoUninitialize() }
    }
}

fn shortcut_property(store: &IPropertyStore, key: &PROPERTYKEY) -> Option<String> {
    unsafe {
        let mut value = store.GetValue(key).ok()?;
        let mut buffer = [0u16; 32768];
        let converted = PropVariantToString(&value, &mut buffer).is_ok();
        let _ = PropVariantClear(&mut value);
        if !converted {
            return None;
        }
        let end = buffer.iter().position(|&c| c == 0)?;
        String::from_utf16(&buffer[..end]).ok()
    }
}

fn matching_shortcut(path: &Path, executable: &Path) -> bool {
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
    unsafe {
        let Ok(store) = SHGetPropertyStoreFromParsingName::<_, _, IPropertyStore>(
            PCWSTR(wide.as_ptr()),
            None,
            GPS_DEFAULT,
        ) else {
            return false;
        };
        if shortcut_property(&store, &APP_USER_MODEL_ID).as_deref() != Some(APP_ID) {
            return false;
        }
        let Some(target) = shortcut_property(&store, &LINK_TARGET_PATH) else {
            return false;
        };
        std::fs::canonicalize(target).is_ok_and(|target| target == executable)
    }
}

fn find_shortcut(dir: &Path, executable: &Path, depth: u8) -> bool {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return false;
    };
    entries.filter_map(Result::ok).any(|entry| {
        let Ok(kind) = entry.file_type() else {
            return false;
        };
        let path = entry.path();
        if kind.is_dir() && depth > 0 {
            return find_shortcut(&path, executable, depth - 1);
        }
        kind.is_file()
            && path
                .file_stem()
                .is_some_and(|name| name.eq_ignore_ascii_case(OsStr::new("Watch")))
            && path
                .extension()
                .is_some_and(|ext| ext.eq_ignore_ascii_case(OsStr::new("lnk")))
            && matching_shortcut(&path, executable)
    })
}

fn installed_identity() -> bool {
    let Ok(executable) = std::env::current_exe().and_then(std::fs::canonicalize) else {
        return false;
    };
    ["APPDATA", "PROGRAMDATA"]
        .iter()
        .filter_map(std::env::var_os)
        .map(PathBuf::from)
        .any(|base| {
            find_shortcut(
                &base.join("Microsoft/Windows/Start Menu/Programs"),
                &executable,
                2,
            )
        })
}

fn notifier() -> Option<ToastNotifier> {
    if !installed_identity() {
        return None;
    }
    let notifier =
        ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(APP_ID)).ok()?;
    (notifier.Setting().ok()? == NotificationSetting::Enabled).then_some(notifier)
}

pub(super) fn available() -> bool {
    let Some(_runtime) = WinRt::initialize() else {
        return false;
    };
    notifier().is_some()
}

pub(super) fn show() -> bool {
    let Some(_runtime) = WinRt::initialize() else {
        return false;
    };
    let Some(notifier) = notifier() else {
        return false;
    };
    // No user text, identifiers or room names enter Windows notification history.
    let Ok(xml) = XmlDocument::new() else {
        return false;
    };
    let content = HSTRING::from("<toast><visual><binding template=\"ToastGeneric\"><text>Watch</text><text>New activity is available in Watch.</text></binding></visual></toast>");
    if xml.LoadXml(&content).is_err() {
        return false;
    }
    let Ok(toast) = ToastNotification::CreateToastNotification(&xml) else {
        return false;
    };
    notifier.Show(&toast).is_ok()
}
