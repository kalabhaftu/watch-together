# ADR 0034: Web camera device selection

Date: 2026-12-02
Status: accepted; web source is implemented, browser/device behavior remains unverified.

## Context

Room members may have multiple cameras or may unplug a selected camera. Users need to select a device explicitly while retaining a clear camera-off permission boundary. The browser's device inventory may omit labels or hide devices until permission has been granted.

## Decision

- Enumerate local video inputs with `Room.getLocalDevices('videoinput', false)`, so opening the selector does not request camera permission. Use a numbered fallback label when the browser does not expose a device name.
- Allow switching through LiveKit only after the user selects a camera. When the camera is off, discard any stale local publication before switching so the SDK updates its pending/default capture device without starting capture. Starting capture remains a separate user action that may trigger the browser permission prompt.
- Refresh the inventory on LiveKit and browser device-change events. If the selected device disappears, retain and label that selection as unavailable. Do not silently switch to another camera; require the user to select a listed device.
- If an active device switch fails after the previous track has ended, unpublish and turn off that track through the shared operation queue. Show recovery guidance so the UI does not claim a dead camera is still live.
- Serialize camera on/off, device switches, quality restarts, and recovery through one camera-operation queue. Keep inventory/state in a device hook and the selector in a focused component; the room camera control composes them with the quality and preview modules.
- Preserve the selected device when applying a quality restart. When the user explicitly turns the camera on, recreate an existing muted publication so the latest profile and device options are applied; LiveKit otherwise ignores new capture options when re-enabling that publication. Discard ended tracks during recovery as well.

## Consequences and limits

This adds no dependencies and keeps camera permission user initiated. Typecheck and the Next.js production build pass. Permission prompts, device enumeration/label behavior, unplug recovery, device switching, capture quality, and browser-specific SDK behavior still require browser verification with a configured LiveKit room. No DRM or platform permission behavior is bypassed.
