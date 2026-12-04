# ADR 0054: Native resumable media uploads in Tauri

## Status

Accepted and implemented in Tauri source; native compilation and runtime behavior remain unverified.

## Context

The desktop client needs to add files to the private media library while keeping large video bytes out of React IPC. Upload access must originate from an explicit local file action, preserve the API's owner-scoped resumable sessions, and avoid loading a whole video into WebView memory.

## Decision

- Accept one supported video at a time through Tauri's native file-drop event. Rust examines at most 16 paths from each drop event before canonicalizing and records accepted paths for five minutes. Upload commands require a path seen in that native event. Rust also validates the regular file, supported extension, and 1-byte to 2-GiB size range.
- Keep the authenticated session and HTTP transfer in the Rust API client. Rust reads the file in bounded 4 MiB parts, computes SHA-256 for every part and the complete file, verifies saved part hashes before sending any new part, and validates the API's part and completion responses.
- Send each raw part with its SHA-256 header and a 120-second request timeout. Give cancellation a 150-second timeout so it can wait for the API's per-upload lock while an in-flight part finishes. Send progress metadata over a Tauri IPC channel; do not send the video bytes through React.
- Resume the single active session matching the dropped file's exact name and size. The API remains authoritative for account ownership, quotas, part integrity, and completion.
- Keep the current file-drop workflow dependency-free. File picker support, desktop download, and playback from the private library remain separate work.

## Consequences

The desktop source now supports file-drop upload, saved-session resume, cancellation, and per-part progress. If the media-library screen is unmounted during a transfer, Rust continues the request; a later screen refresh can show saved parts, but the live progress display is not retained across navigation.

Each new upload currently uses a fresh clientUploadId. If the API completed an upload but the completion response was lost, a later drop may create a duplicate asset. Reuse a stable clientUploadId across completion retries before treating this as robust idempotent recovery.

Rust formatting, offline locked Cargo metadata, TypeScript syntax-only transpilation, and diff checks passed. No tests were run. Native compilation is blocked by the missing apps/desktop/src-tauri/icons/icon.ico; native drop, network transfer, API/database behavior, and WebView progress remain unverified.
