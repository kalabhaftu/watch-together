# Android acceptance evidence

This record covers the native Android goal. The Web implementation and shared contracts remain the source of truth for current behavior. Platform administration and monetization are outside the Android scope.

## Implementation and checks

| Requirement | Current evidence | Verification still needed |
| --- | --- | --- |
| Native app and visual layout | [Android source](../apps/android/app/src/main/java/com/watch/app) uses Kotlin, Compose Material 3, adaptive navigation and Watch design tokens. The system status bar is visible. | Compare the current Web and Android screens across phone, landscape, tablet and large font settings. Pixel-identical rendering has not been established. |
| Auth and accounts | Auth restoration, guest creation and upgrade, invitations, account settings, sessions, export and deletion have API-backed source. The fixed HTTPS origin and encrypted cookie jar are used. | Verify guest and account transitions, email links and account changes against the live API. |
| Rooms and social | Room management, chat, pins, attachments, direct messages, friends, discovery, watchlists and screenings have feature-scoped source. | Verify authorization, concurrent changes, offline recovery and cross-client history with separate authorized accounts. |
| Current room controls | Queue search preserves original item positions. Room watchlist authors and owners can edit titles, and owners can extend temporary rooms through the lifecycle API. | Verify authorization, revision changes and refresh against the current API. |
| Navigation and recovery | Account-scoped in-memory tab snapshots remain visible during revalidation. Direct-message alerts are suppressed only for the open conversation, and queued messages schedule follow-up work behind an active retry. | Verify account switching, connection loss and outbox replay on a device. |
| Playback and media | Media3, a media session service, synchronized room playback, native PiP, subtitles, local file matching and library upload/playback are implemented. A synthetic WebM was uploaded, played as the original and entered native PiP on the Tecno device using an earlier APK. The YouTube iframe uses the provider API. | Verify adaptive HLS, supported room streams, local matching, PiP exit and background controls on hardware. The France 24 source failed to connect during a device check. |
| Calls and projection | LiveKit, audio focus and routing, runtime permissions and a declared projection foreground service are present. Screen capture requires system consent and local preview confirmation. | Verify two-party audio/video, Bluetooth, permission changes and screen capture delivery on physical devices. |
| Shared browser | The Android Neko viewer uses short-lived authorized sessions, input controls and reconnect handling. | Verify live video, audio, input permissions and recovery against an enabled browser service. |
| Notifications and offline | In-app preferences, session-scoped revalidation, outbox recovery and optional configured FCM are implemented. | Verify network transitions, push delivery and account switching against the configured services. |
| Packaging | Earlier debug APKs were assembled and installed on the connected Tecno device. Release signing supports an optional external keystore configuration. | The current combined build and release bundle are recorded in the progress tracker. Signed distribution requires a private signing key. |

## Device and cross-client verification

Device checks covered installation, cold start, home, room navigation, the chat composer, the activity picker, the inactive browser screen, notifications and the media library. A synthetic WebM confirmed upload, original playback, PiP entry and deletion on an earlier APK. The test asset was removed from the library and the device. These checks do not establish synchronized room playback, media capture or cross-account correctness.

The project has Kotlin unit tests for contract parsing, URL routes, outbox policy, export validation, file fingerprints, synchronization, subtitles and touch seeking. Dedicated Compose instrumentation and cross-platform integration test suites are not present. The required Web–Android, Desktop–Android and Android–Android checks need separate authorized sessions and working media services. Accessibility and low-end performance measurements remain open.
