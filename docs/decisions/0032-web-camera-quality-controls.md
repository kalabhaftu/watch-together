# ADR 0032: Web camera quality controls

Date: 2026-12-03
Status: accepted; web source is implemented, browser behavior remains unverified.

## Context

Room camera capture needs a low-bandwidth option. The browser's connection estimate is approximate and may be absent, while camera capture remains an explicit user action. Any automatic quality choice should use the existing estimate without probing the network or making a throughput guarantee.

## Decision

- Keep camera quality selection in the web media client. Do not send estimates to the API or start network probes.
- Offer Automatic, Data saver, Standard, and High. The fixed choices request capture up to 180p, 540p, and 720p respectively.
- Automatic uses browser connection estimates when available: 180p for offline, `slow-2g`, `2g`, or estimated downlink at or below 0.5 Mbps; 360p for browser Data Saver, `3g`, or downlink below 1.5 Mbps; otherwise 540p. While the estimate is checking, request 360p; when the API is unsupported, request 540p.
- The browser exposes a downstream estimate, not an upload measurement. Automatic treats it only as a rough proxy for outgoing camera capacity and says so in the UI; users can select a fixed profile.
- Wait four seconds before applying an automatic profile change so transient estimate changes do not repeatedly restart camera capture. Explicit profile choices apply immediately.
- Initialize the camera profile from the signed-in account's media Data Saver preference: Automatic maps to Automatic, High to High, Balanced to Standard, and Data Saver/Extreme Data Saver to the lowest camera profile. A camera-quality selection overrides the account default for the current room.
- Apply the selected `VideoPresets` resolution when the user starts the camera and use serialized, latest-profile `LocalVideoTrack.restartTrack` updates for later changes. The camera toggle, device switch, quality restart, and recovery share one operation queue. Preserve the selected camera device when restarting a track. If a profile changes while the camera is off and a muted publication would ignore new capture options when unmuted, recreate that publication on the next explicit camera-on action.
- If a restart fails after LiveKit has stopped the old capture, unpublish the broken camera track, turn the camera off, and report that the user can retry. The next explicit camera-on action creates a fresh track.
- Describe profiles as capture requests. Browser/device constraints may produce a lower resolution; the selected profile does not guarantee media throughput or a bitrate.
- Keep camera-off available as the user's audio-only choice. Tauri and Android adapters are separate future work.

## Consequences and limits

This reuses the pinned LiveKit SDK and existing browser estimate, with no new service or dependency. Web typecheck and production build pass. Camera permission prompts, profile changes, capture output, browser-estimate quality, and remote video behavior still need browser verification. Device inventory and switching follow ADR 0034.
