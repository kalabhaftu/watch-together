# Watch for Android

The native client uses Kotlin, Jetpack Compose Material 3, Media3, LiveKit and the existing Watch API. Platform administration is available on the Web only. See [Android status](../../docs/FEATURE_MATRIX.md#native-android-status) for limitations.

## Build on Windows

Use Java 17 and the Android SDK with platform 36 and the installed build tools. Copy `local.properties.example` to `local.properties` and set `sdk.dir`. All builds use the fixed Watch VPS API at `https://172.233.12.170:8443` and Web origin at `https://172.233.12.170`. Users cannot edit the server address.

From `apps/android` run `.\gradlew.bat --offline assembleDebug lintDebug testDebugUnitTest` after the required dependencies are cached. Remove `--offline` only when dependencies need downloading. Install with `adb install -r app\build\outputs\apk\debug\app-debug.apk` when a device is connected.

App Links require Digital Asset Links on the configured Web host. Hosting is configured separately.

## Release bundle

Run `.\gradlew.bat --offline :app:bundleRelease` from `apps/android` once the release dependencies are cached. Without signing configuration, Gradle produces an unsigned bundle.

For a signed bundle, set `WATCH_ANDROID_KEYSTORE_PATH`, `WATCH_ANDROID_KEYSTORE_PASSWORD`, `WATCH_ANDROID_KEY_ALIAS` and `WATCH_ANDROID_KEY_PASSWORD` in the environment or in the untracked `local.properties`. Environment values take precedence. The keystore path may be absolute or relative to `apps/android`. Keep the keystore and passwords outside version control. Partial configuration fails the build.

Screen sharing requests Android's projection consent. On Android 10 and later, an active microphone can optionally carry permitted device audio through [LiveKit's screen audio mixer](https://docs.livekit.io/reference/client-sdk-android/livekit-android-sdk/io.livekit.android.audio/-screen-audio-capturer/index.html). Muting the microphone stops the audio mix. Live audio delivery and background behavior still require verification with a second participant.

Watch-hosted HLS playback offers Audio only when Media3 exposes a separate Watch audio playlist. Switching preserves the local position, playback rate and paused state. The player returns to the video master on failure. Audio output, room synchronization and network use still require device verification.

The Neko viewer bundle is checked in. Regenerate it from the repository root with `node apps/android/tools/neko/build.mjs` when the pinned Web dependencies and repository patches are installed. The build rejects an outdated Neko transport. To use a separately prepared copy of Neko 3.2.0 with `patches/@m1k1o__neko@3.2.0.patch` applied, pass `--neko-package-dir <directory>`.

The activity and room-tool illustrations are converted from the Web catalog originals. With Pillow 13.0.0 available, regenerate them from the repository root with `python apps/android/tools/catalog/sync-artwork.py`. The generated WebP files are checked in and require no Python dependency to build the app.

Dependency locks cover the configurations resolved by the debug verification build. After an intentional dependency change, run `.\gradlew.bat --offline --write-locks assembleDebug lintDebug testDebugUnitTest` from this directory and review the lockfile changes. Release configurations need their own verification before distribution.

## Optional Android push

To enable FCM, set all four client identifiers in the untracked `local.properties` file before building.

```properties
FIREBASE_APP_ID=your_firebase_android_app_id
FIREBASE_PROJECT_ID=your_firebase_project_id
FIREBASE_API_KEY=your_firebase_client_api_key
FIREBASE_SENDER_ID=your_firebase_project_number
```

Register the matching Android application ID in Firebase. Debug builds use `com.watch.app.debug` and release builds use `com.watch.app`. These are client identifiers, not service-account credentials. Keep the server service account and encryption key on the API host. See [ADR 0207](../../docs/decisions/0207-android-push-backend.md) for server configuration.

After notification permission is granted, the app registers its token with the signed-in account if the API reports push enabled. Push messages contain only a refresh hint. The app fetches notification content with the current session. Sign-out attempts to remove the registration before ending the session. Periodic polling remains available when push is unconfigured. Live FCM delivery and account switching require verification with a configured project.
