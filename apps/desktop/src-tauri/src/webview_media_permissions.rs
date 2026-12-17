use tauri::webview::{PermissionKind, PermissionResponse};

pub(crate) fn permission_response(kind: PermissionKind) -> PermissionResponse {
    match kind {
        // Display capture is only requested by the explicit room screen-share action.
        // getDisplayMedia still requires a user gesture and the WebView's target picker.
        PermissionKind::DisplayCapture => PermissionResponse::Allow,
        _ => PermissionResponse::Default,
    }
}
