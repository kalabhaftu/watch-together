# ADR 0067: Host streaming for local room files

Date: 2026-12-17
Status: accepted for phased implementation; no host-streaming code is implemented yet.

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

This port spans a server-enforced LiveKit publishing policy, a focused Web capture/publish lifecycle, and a room player presentation. The current general-purpose LiveKit token grant must be revised or isolated before an owner-only host stream can be described as secure. The exact provider-side enforcement mechanism and guest presentation contract need to be settled before implementation. No API, UI, or conversion behavior is implemented by this decision; browser/provider authorization, bandwidth, audio capture, and runtime lifecycle remain unverified.
