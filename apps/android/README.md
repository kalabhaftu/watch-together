# Watch for Android

The native client uses Kotlin, Jetpack Compose Material 3, Media3, LiveKit and the existing Watch API. Platform administration is available on the Web only. See [Android status](../../docs/FEATURE_MATRIX.md#native-android-status) for limitations.

## Build on Windows

Use Java 17 and the Android SDK with platform 36 and the installed build tools. Copy `local.properties.example` to `local.properties` and set `sdk.dir` and the API origin. The emulator default is `http://10.0.2.2:3001`. For a physical device, use a reachable development API address. Cleartext access is restricted to debug builds.

From `apps/android` run `.\gradlew.bat --offline assembleDebug lintDebug testDebugUnitTest` after the required dependencies are cached. Remove `--offline` only when dependencies need downloading. Install with `adb install -r app\build\outputs\apk\debug\app-debug.apk` when a device is connected.

For release, set `RELEASE_API_ORIGIN` to the HTTPS API origin, `WEB_LINK_HOST` to the public Web host, and `WEB_ORIGIN` to the server's allowlisted Web origin for protected media mutations. The debug emulator default uses `http://localhost:3000` for that origin. App Links also require the corresponding Digital Asset Links file on that host. Release signing and hosting are configured separately.

The Neko viewer bundle is checked in. Regenerate it from the repository root with `node apps/android/tools/neko/build.mjs` when the pinned Web dependencies are installed.

Dependency locks cover the configurations resolved by the debug verification build. After an intentional dependency change, run `.\gradlew.bat --offline --write-locks assembleDebug lintDebug testDebugUnitTest` from this directory and review the lockfile changes. Release configurations need their own verification before distribution.
