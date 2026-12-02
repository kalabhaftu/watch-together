# ADR 0035: Web screen-share quality profiles

Date: 2026-12-03
Status: accepted; web source is implemented, browser/LiveKit capture and publication behavior remains unverified.

## Context

Screen sharing currently captures at browser defaults. The master development brief calls for configurable resolution and frame rate and treats low-bandwidth support as a top-priority requirement. Browser display capture constraints are advisory, vary by browser/OS, and must retain the existing user-gesture permission flow.

## Decision

- Offer Automatic, Extreme Data Saver, Data Saver, Standard, and High targets. Use the pinned LiveKit `ScreenSharePresets` for capture dimensions/frame rate and a matching `screenShareEncoding` bitrate/frame-rate cap when publishing.
- Automatic uses the existing approximate browser download estimate only as a rough upload-capacity proxy: choose Data Saver while checking, Extreme Data Saver for offline/very slow links, Data Saver for browser Data Saver/3G/limited estimates, and Standard otherwise. Unsupported estimates use Standard. Manual choices override Automatic.
- Initialize the screen-share profile from the account's media Data Saver preference: Automatic, Extreme Data Saver, Data Saver, Standard, and High map to their matching targets. A screen-share selection overrides the account default for the current room; it is frozen for each capture.
- Wait for the account settings request, up to its bounded fallback, before enabling a new camera or screen-share capture or quality selection. The camera can still be turned off while this setting loads.
- Pass screen capture resolution as advisory constraints and set the captured track's content hint to `detail`. Safari 17 and iOS 17+ omit resolution constraints because the pinned SDK documents a low-resolution capture bug there; encoder bitrate/frame-rate caps still apply.
- Freeze the chosen profile when the user starts screen capture. The preview remains local and private. Publish the video with the profile's encoding cap only after the separate Share action; optional screen/tab audio remains independently opted in.
- Show `MediaStreamTrack.getSettings()` dimensions and frame rate when available. Describe profile values as requests/encoding caps, not guaranteed resolution, bitrate, or upload capacity. Quality selection is disabled after capture starts; the user must stop and choose a new preview to change the capture profile.

## Consequences and limits

This adds no dependency, database state, provider service, or change to the explicit permission boundary. Web typecheck and production build pass. Browser picker behavior, actual capture output, Safari fallback, LiveKit encoded bitrate/frame rate, and remote playback require verification in a configured room; estimated network state is not upload measurement.
