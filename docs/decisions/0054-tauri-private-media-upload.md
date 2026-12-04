# ADR 0054: Native resumable media uploads in Tauri

## Status

Accepted and implemented in Tauri source; native compilation and runtime behavior remain unverified.

## Context

The desktop client needs to add files to the private media library while keeping large video bytes out of React IPC. Upload access must originate from an explicit local file action, preserve the API's owner-scoped resumable sessions, and avoid loading a whole video into WebView memory.

## Decision

- Accept one supported video at a time through Tauri's native file-drop event. Rust examines at most 16 paths from each drop event before canonicalizing and records accepted paths for five minutes. Upload commands require a path seen in that native event. Rust also validates the regular file, supported extension, and 1-byte to 2-GiB size range.
- Keep the authenticated session and HTTP transfer in the Rust API client. Rust reads the file in bounded 4 MiB parts, computes SHA-256 for every part and the complete file, verifies saved part hashes before sending any new part, and validates the API's part and completion responses.
- Send each raw part with its SHA-256 header and a 120-second request timeout. Give cancellation a 150-second timeout so it can wait for the API's per-upload lock while an in-flight part finishes. Send progress metadata over a Tauri IPC channel; do not send the video bytes through React.
- Resume only an active session whose content-derived clientUploadId matches the dropped file. Web and Tauri share the same fingerprint protocol so either client can continue a session created by the other. The API remains authoritative for account ownership, quotas, part integrity, and completion.
- Keep the current file-drop workflow dependency-free. File picker support, desktop download, and desktop playback from the private library remain separate work.

## Consequences

The desktop source now supports file-drop upload, saved-session resume, cancellation, and per-part progress. If the media-library screen is unmounted during a transfer, Rust continues the request; a later screen refresh can show saved parts, but the live progress display is not retained across navigation.

Web and Tauri derive the same stable UUIDv8 clientUploadId from a versioned domain, account ID, exact filename and file size, and the ordered 4 MiB part numbers, sizes, and SHA-256 hashes. This binds the ID to exact content while supporting cross-client recovery; the API recomputes the fingerprint from stored part rows and rejects mismatched UUIDv8 IDs before assembly. Before create, each UI refreshes stored items and skips an exact filename/size/hash match; the API can also return the existing item for a retried ID, and both clients validate its hash. Rust resumes an active session only when its ID exactly equals the prepared file ID, checks the authenticated account against the account used to prepare the ID before create and transfer, and includes expectedAccountId in create requests for an API-side comparison within the authenticated request. Pre-fingerprint sessions with another ID cannot be resumed by current clients and must be canceled or expire before re-upload. These behaviors are source-level only and require browser/native/API runtime verification, including account switches, lost responses, cross-client resume, and same-name/same-size files with different content.

API and Web typechecks, Rust formatting, offline locked Cargo metadata, nine-module TypeScript syntax-only transpilation, and diff checks passed on 2026-12-04. No tests or production builds were run this turn. Offline locked Rust cargo check passes after adding the generated Watch icon; Windows packaging, native drop, network transfer, API/database behavior, browser resume, and WebView progress remain unverified.
