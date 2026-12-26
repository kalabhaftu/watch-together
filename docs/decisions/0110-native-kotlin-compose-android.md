# ADR 0110: Native Kotlin and Jetpack Compose for Android

**Status:** Accepted (2026-12-26)
**Supersedes:** Earlier Flutter/Dart Android client assumptions in `MASTER DEVELOPMENT PROMPT.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, and `docs/development/TOOLCHAIN.md`.

## Context

The Watch Android client (`apps/android`) was originally specified in planning documents as a Flutter/Dart application with Kotlin platform channels for media and LiveKit capabilities. Before initializing `apps/android`, we reassessed the media, real-time communications, Picture-in-Picture, and local toolchain requirements:

- Watch requires synchronized room playback with hardware decoding, drift correction, local file fingerprinting, HLS adaptive streaming, and `MediaSessionService`.
- Watch requires seamless native Android Picture-in-Picture (`PictureInPictureParams`) when leaving a room, Bluetooth/speaker `AudioFocus` management, and screen sharing using `MediaProjection` inside a declared `mediaProjection` foreground service.
- The local Windows development environment already has Android SDK 36, Java 17, and cached Gradle 9.1.0 + Jetpack Compose BOM / Material 3 / Navigation 3 / Ktor / Coil dependencies from a sibling native Android workspace, while Flutter/Dart SDKs were not installed.

## Decision

Build `apps/android` as a **native Kotlin + Jetpack Compose (Material 3)** application targeting `minSdk = 26`, `targetSdk = 35`, and `compileSdk = 36`, matching the rewritten Web UI (`apps/web/src/app`) and consuming the existing NestJS/Fastify HTTP, SSE, and LiveKit API contracts:

- **UI & Design Tokens:** Compose Material 3 with custom `WatchTheme` generated from `packages/design-tokens/tokens.json` (`WatchTokens.kt`), Instrument Sans typography with tabular numerals (`tnum`), Hugeicons rounded outline vectors, and Watch monochrome dark surfaces (`#000000` / `#0A0A0A` / `#121212` / `#262626`).
- **Media & Sync:** AndroidX Media3 (`ExoPlayer`, `ExoPlayer-HLS`, `MediaSessionService`, `OkHttpDataSource`) with drift-correcting clock sync and local/shared SRT+VTT subtitles.
- **Calls & Screen Share:** Official LiveKit Android SDK + `MediaProjection` foreground service (`foregroundServiceType="mediaProjection"`).
- **YouTube & Shared Browser:** Official YouTube IFrame Player API via `WebView` bridge (per ADR 0073) and Shared Browser (VBrowser) session/controller integration honoring `SHARED_BROWSER_ENABLED`.
- **Auth & Offline Queues:** Persistent `HttpOnly` cookie jar encrypted at rest with Android Keystore AES-GCM, WorkManager for offline message outbox retries and notification polling (no Firebase/FCM since `apps/api` uses in-app/SSE + Web Push rather than FCM).

## Consequences

- Eliminates Flutter engine overhead and platform-channel marshalling for Media3, PiP, `MediaProjection`, and LiveKit WebRTC tracks.
- `packages/design-tokens/generate.mjs` generates `WatchTokens.kt` alongside CSS, TypeScript, and legacy Dart outputs.
- Existing tracked Web, API, and Desktop progress records remain unchanged; Android milestone tracking reflects the native Kotlin/Compose stack going forward.
