# ADR 0068: Tauri room camera and screen sharing

- Status: Accepted for source implementation; native runtime verification pending
- Date: 2026-12-17

## Context

The Tauri room voice client joined LiveKit as an audio-only participant. The existing API token already permits authenticated room members to publish camera, screen-share video, and optional screen-share audio. The desktop master prompt calls for user-controlled camera and screen sharing, a private screen preview, a persistent active indicator, and immediate capture cleanup when sharing stops or permission ends.

## Decision

- Keep microphone connection and mute state in the existing room-audio hook. Give focused camera, screen-share, and remote-video modules access to the current LiveKit room; do not add a new API token or permission contract.
- Start camera capture only from the explicit camera button. Start display capture only from the explicit screen picker action. Keep the selected display private until the user previews it and confirms publication.
- Default display capture to video only. Screen audio requires an explicit opt-in before opening the picker.
- Permit the Tauri WebView `DisplayCapture` permission request so its display picker can run. Leave all other permission kinds at Tauri's default response. Do not add filesystem, shell, or broad operating-system permissions.
- Publish screen video with a 600 kbit/s and 15 fps cap. End camera and display tracks on user stop, capture end, room change, leave, disconnect, and unmount; remove remote-video listeners on teardown.
- Use WebView media capture as the Windows-first prototype. Do not claim camera, display capture, picker, or screen-audio support until Windows WebView2 is exercised. If it cannot meet the required capture workflow, investigate a narrowly scoped native capture adapter before expanding support.

## Consequences

No backend migration or dependency change is needed. Tauri room capture has separate source modules for browser capture, LiveKit publication/subscription, camera lifecycle, screen-share lifecycle, and video presentation. Rust offline compilation and focused strict TypeScript checks can validate source shape, but cannot establish native picker, camera permission, capture, audio, bandwidth, or two-client behavior.
