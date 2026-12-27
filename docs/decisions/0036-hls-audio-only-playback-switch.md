# ADR 0036: Safe HLS audio-only switching

Date: 2026-12-03
Status: deferred pending VOD and live-playback verification.

## Context

The master brief lists Audio only as a Data Saver mode and requires an audio-only fallback. The current HLS.js quality adapter uses `hls.levels` after manifest parsing. In the pinned HLS.js source, `LevelController` filters audio-only variants out whenever the manifest also contains video variants. The raw `MANIFEST_LOADED` data still exposes candidate child URLs, but loading one directly replaces the media source and loses the master-manifest context.

## Decision

- Keep the existing 240p and 480p browser-estimate caps and manual rendition choices.
- Do not automatically reload an audio-only child playlist based on an estimate until switching has been verified against representative VOD and live manifests, including playback position, live-window behavior, discontinuities, master variables, content steering, and audio/subtitle relationships.
- Keep Audio only as an open product requirement for mixed audio/video HLS manifests. A playlist already parsed by HLS.js as audio-only can play, but that does not implement a safe fallback from a mixed manifest.

## Consequences

The web player does not claim audio-only fallback for mixed HLS manifests. Implementing it requires representative fixture coverage and browser playback verification before enabling automatic or manual child-playlist switching. Existing network estimates remain approximate and do not trigger active probes.

[ADR 0185](0185-first-party-hls-audio-only.md) describes the narrower manual option for first-party VOD. External and live manifests remain deferred.
