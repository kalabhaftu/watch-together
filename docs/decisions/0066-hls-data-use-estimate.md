# ADR 0066: Approximate active HLS data-use estimate

Date: 2026-12-17
Status: implemented in Web and Tauri source; playback behavior remains unverified.

## Context

The master brief asks playback to help users understand expected bandwidth use. The Web and Tauri HLS.js integrations know which advertised rendition is active, while native HLS leaves rendition choice inside the browser or WebView.

## Decision

- Track HLS.js `LEVEL_SWITCHED` events and expose the active level's advertised bitrate through each platform's HLS playback adapter.
- Show an approximate decimal MB-per-minute conversion in Web and Tauri quality controls.
- Label the value as approximate and explain that actual use changes with content and audio. Do not present it as measured transfer volume or a guaranteed cap.
- Do not show a bitrate estimate for native HLS, where the browser does not expose the selected level to this control.

## Consequences

This reuses existing playback adapters and adds no API, schema, dependency, or telemetry. The advertised bitrate may differ from observed network traffic; browser, WebView, and assistive-technology behavior still need verification.
