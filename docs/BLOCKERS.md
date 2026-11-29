# Blockers

- **Local infrastructure verification:** Docker is not on PATH. Install and start Docker Desktop with Compose to validate the development database and Redis services. No credentials are needed. The Compose draft is not verified.
- **Android verification:** Flutter and Dart are not on PATH. Install Flutter stable and configure the Android SDK before the Android milestone. The SDK and native device/emulator setup remain unverified.
- **Desktop verification:** Windows native prerequisites and packaging have not been checked; Rust being present does not establish that a Tauri build works.
