# ADR 0069: Tauri camera-device selection

- Status: Accepted for source implementation; Windows device behavior remains unverified
- Date: 2026-12-17

## Context

The desktop camera capture used the operating system's default camera only. Web already offers permission-free device inventory and explicit selection. The Windows-first desktop flow should let users choose among cameras while preserving the explicit camera-on permission boundary.

## Decision

- Enumerate `videoinput` devices through `navigator.mediaDevices.enumerateDevices()` without calling `getUserMedia`; filter out empty and synthetic `default` IDs from the individual device list.
- Keep a system-default option even if the device list is empty or device labels are hidden. Render a numbered fallback label when a camera has no exposed name.
- Keep the selected device visible as unavailable if it disappears. Do not silently substitute a different camera; exact device selection should fail with a recoverable capture error.
- Allow device selection only while the camera is off. Turning the camera on remains a separate user action and uses the selected device ID as an exact capture constraint.
- Refresh the inventory on browser `devicechange` and after camera capture starts so newly available labels can appear; clear the inventory state when the room closes or the media panel is disabled.

## Consequences and limits

No dependency, backend contract, or native permission was added. The implementation is in focused camera-device hook and selector modules. Camera permission prompts, Tauri WebView2 enumeration/labels, exact-device capture and unplug behavior remain unverified until the Windows runtime is available.
