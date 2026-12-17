# ADR 0050: Tauri room voice starts with audio-only parity

Date: 2026-12-04
Status: implemented in Tauri source; build and media runtime remain unverified.

## Context

The web room voice panel already uses the shared five-minute LiveKit token endpoint. Tauri has a process-memory API cookie jar and the same room membership contract, but no media client. Camera and screen sharing require additional capture, preview, and permission workflows, so the first native slice should cover voice only.

## Decision

- Pin `livekit-client` at the same exact `2.26.1` version as web and update the independent desktop lockfile without downloading packages.
- Fetch the token through a focused Rust command using the existing authenticated API transport. Validate the room-bound response and never expose LiveKit server credentials to the client.
- Use the shared TypeScript token contract in the desktop client. Keep the short-lived token in the LiveKit room object's memory; clear the room and tracks on leave, room change, or component teardown.
- Require an explicit Join voice action before requesting microphone permission and publishing audio. Provide mute, leave, participant names, remote audio, reconnect state, and a user action to resume blocked audio playback.
- Keep camera and screen sharing out of this audio slice; they remain unimplemented in Tauri.
- Add `wss:` to Tauri's `connect-src` because the token API supplies the media endpoint at runtime and the deployment host is not known at app build time. Release clients still reject insecure `ws:` endpoints. The API is the trusted endpoint source; the scheme-level CSP permits secure WebSocket connections to any host.

## Consequences and limits

No API or database change is needed. The desktop package lockfile was updated with lockfile-only resolution; no package tarballs or crates were downloaded. Tauri's Rust token command validates URL scheme and loopback development policy, room binding, JWT shape, response sizes, and timestamp format. The shared client contract also checks token expiry at connection time.

No tests were run. Rust formatting, desktop TypeScript syntax transpilation, offline lockfile consistency, JSON parsing, and diff checks passed. The desktop typecheck/native package and microphone permissions, WebRTC, autoplay, provider connectivity, room leave/revocation, and cross-client behavior remain unverified. Offline locked Rust cargo check now passes after restoring the generated icon; Windows packaging and the desktop WebView remain unverified. Tauri scheme-level WebSocket allowance is broader than a fixed host allowlist and should be narrowed if the service host becomes a stable deployment value.

References: [Tauri Content Security Policy](https://v2.tauri.app/security/csp/), [LiveKit JavaScript Client SDK](https://docs.livekit.io/reference/client-sdk-js/).

The later camera and screen-sharing source extension, including its WebView capture policy and runtime limitations, is recorded in [ADR 0068](0068-desktop-room-camera-and-screen-sharing.md); the original audio-only verification limits still apply.
