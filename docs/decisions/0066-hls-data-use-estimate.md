# ADR 0066: Approximate active HLS data-use estimate

Date: 2026-12-17
Status: implemented in source; browser playback behavior remains unverified.

## Context

The master brief asks playback to help users understand expected bandwidth use. The Web HLS.js integration knows which advertised rendition is active, while native HLS leaves rendition choice inside the browser.

## Decision

- Track HLS.js `LEVEL_SWITCHED` events and expose the active level's advertised bitrate through the shared playback hook.
- Show an approximate decimal MB-per-minute conversion in the shared quality control used by room and personal-library playback.
- Label the value as approximate and explain that actual use changes with content and audio. Do not present it as measured transfer volume or a guaranteed cap.
- Do not show a bitrate estimate for native HLS, where the browser does not expose the selected level to this control.

## Consequences

This reuses the existing Web HLS adapter and adds no API, schema, dependency, or telemetry. The advertised bitrate may differ from observed network traffic; browser-level playback and assistive-technology behavior still need verification.
