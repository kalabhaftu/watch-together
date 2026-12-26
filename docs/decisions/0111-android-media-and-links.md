# ADR 0111 — Android media sessions and links

## Decision

The Android media service binds to the room's actual Media3 player. Trusted system controls send room commands through the same authorization and revision flow as the in-app controls. The service stops when the local source is unloaded. YouTube uses the official IFrame API in a WebView.

Account and invitation links are handled through Android intents. Release builds require an HTTPS API origin. Configure `WEB_LINK_HOST` for the public Web host when it differs from the API origin and publish the app's Digital Asset Links association for the release signing certificate. Debug links and shared text are handled locally against the configured API.

The shared-browser viewer bundles the pinned Neko client into a checked-in Android asset. Regenerate it with `node apps/android/tools/neko/build.mjs` using the existing Web dependency installation. The viewer requests a room-scoped gateway cookie and a short-lived WebSocket ticket. The API remains responsible for membership and controller authorization.

The Android client uses the room media catalog and server-authoritative activity commands, with compact native presentations. Home and room tours can be skipped and replayed. URL queue subtitles use the same bounded upload and selection APIs as the Web client. YouTube controls follow the account's Watch-only, hybrid or YouTube-only preference.

Queue suggestions and screenings also have standalone room pickers. Suggestion responses use the API's `addedByUserId` field and are checked against the selected room. The same repository supplies the in-room queue controls.

Watch owns call audio focus and communication-device routing. Bluetooth selection requests the Android runtime permission when required. Playback-only LiveKit connections do not change call routing, and host-stream listening uses media audio focus. Screen sharing waits for foreground-service promotion before passing the consent result to LiveKit.

## Limitations

The local-file host publisher uses a second muted decoder and sends video only. Screen-share audio, immediate push delivery and physical-device verification remain open. Android polls notifications through WorkManager when permitted, subject to system scheduling. The Android subscriber uses a separate LiveKit connection for an advertised host stream. Media projection requires explicit system consent. App Links, WebRTC, audio routing and PiP need device verification. No provider secrets are embedded in the app.
