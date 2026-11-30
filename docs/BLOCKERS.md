# Blockers

- **Local infrastructure verification:** Docker is not on PATH. Install and start Docker Desktop with Compose to validate the development database and Redis services. No credentials are needed. The Compose draft is not verified.
- **Android verification:** Flutter and Dart are not on PATH. Install Flutter stable and configure the Android SDK before the Android milestone. The SDK and native device/emulator setup remain unverified.
- **Desktop verification:** Windows native prerequisites and packaging have not been checked; Rust being present does not establish that a Tauri build works.
- **Turbo workspace pipeline:** Its Windows binary download remains too slow to complete. The workspace config exists, but Turbo task execution is unverified. Retry the 2.11.13 binary install when registry throughput permits.
- **Web dependency verification:** The pinned web package graph has not yet resolved into the shared lockfile because registry metadata requests reset or time out. A low-concurrency lockfile-only retry is underway; once resolved, install the pinned packages and run the web build and typecheck.
