# ADR 0067: Host streaming for local room files

Date: 2026-12-17
Status: accepted; Web/API/Tauri source implemented, runtime verification pending.

## Context

The OSS reference supports explicit host streaming by capturing its local video element and publishing the resulting tracks through its room media path. Its restored conversion checkbox depends on that broader flow. Watch currently synchronizes a bounded local-file fingerprint and playback controls, while each participant plays a matching local copy. It has no host-file capture/publish path or stream-specific session contract. Existing LiveKit room tokens grant screen-share publishing to every current room member, so a client-side “owner only” check would not enforce a host-only stream.

## Decision

- Implement host streaming as a separate, explicit local-playback mode before porting client-side format conversion.
- Keep the selected source file on the host device. Capture the existing fingerprint-matched room video element only after a user action; never upload it implicitly or ask for OS screen capture.
- Preserve the current playback snapshot and fingerprint as the logical source and synchronization authority. Guests may continue using matching local files as a fallback.
- Require current room membership and playback ownership for starting a host stream. The server must enforce any stream-specific publishing authorization; track names, participant metadata, and client-side owner checks are not authorization.
- Show a clear host-stream state and provide stop/cleanup for source changes, room changes, playback mismatch, track end, disconnect, and component teardown. Do not silently restart after reconnect.
- Start with the browser's native media capture when supported. Treat transcoding as a later opt-in compatibility feature with separate capability, resource, lifecycle, and download review; unsupported formats must fail visibly without automatic conversion.
- Preserve applicable MIT notices for any substantial implementation copied from the reference. Do not port its branding, legacy relay credentials, or framework-specific transport wholesale.

## Consequences

The Web and Tauri implementations capture the existing matched video element after an explicit owner action and publish its available video/audio tracks to a dedicated LiveKit room for a UUID session generation. The API issues a 60-second publisher token only to the current room owner and subscriber tokens only to current members who present the active playback fingerprint and session ID. The synchronized playback snapshot carries the current nullable `streamSessionId`; source changes, ownership transfer, queue advancement/removal, membership removal, and explicit stop revoke the active joined publisher and clear the session. Guests can explicitly choose the stream or a matching local copy. Migration 0050 was applied to the isolated verification database on 2026-12-20; playback and LiveKit runtime behavior remain unverified. Tauri's Rust transport compiles offline. Desktop dependencies are installed, but desktop TypeScript no-emit checking passes; Vite build, UI/runtime and LiveKit behavior remain unverified.

LiveKit JWTs are stateless. A publisher/subscriber token that has not joined may remain usable in its isolated old room until its 60-second expiry if provider revocation finds no participant. Stale session IDs cannot obtain new tokens or stop a newer stream. Browser/WebView capture support, audio behavior, provider authorization/revocation, database races, bandwidth, and runtime lifecycle remain unverified. No transcoding, implicit upload, or OS display capture is implemented; conversion remains a separate future opt-in phase.
