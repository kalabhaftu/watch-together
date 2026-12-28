# Blockers

**Notification release activation**

The execution policy rejected the service-activation commands. The new release is built and its additive migrations are applied, but the previous API and Web remain active. See [ADR 0204](decisions/0204-notification-staging-release.md).

**Shared-browser audio and filtering**

The current staging release passed Chromium video, navigation, two-account permissions and cleanup. Audible output and effective extension filtering remain unverified. Earlier staging revision and route failures below are historical. See [ADR 0199](decisions/0199-staging-port-and-browser-navigation.md).

**Browser diagnostic cleanup route**

The live staging API at `9f243ea` returned 404 for the anonymous room-deletion route probe. Diagnostics now stop before creating guests or rooms when that route is unavailable. Updating the API requires a migration review. See [ADR 0167](decisions/0167-browser-diagnostic-cleanup-preflight.md).

**Shared-browser destination and media checks**

An isolated staging probe decoded video over TURN. The latest Web diagnostic stalled on JavaScript assets before browser controls loaded, while VPS loopback assets responded quickly. The cause is unknown. Staging is on 9f243ea, which predates the room-deletion route used by diagnostic cleanup. The disposable room and guests were removed with guarded cleanup. Audio, filtering and ordinary client networking remain unverified. See [ADR 0156](decisions/0156-browser-second-account-video.md).

**Native sharing and browser verification**

Native room sharing and the new shared write limits have passed source checks only. Browser navigation showed the requested page on the second attempt, while the first showed an unavailable page. Audio, filtering and live second-account control remain unverified. See [ADR 0152](decisions/0152-browser-navigation-diagnostic.md).

**Administrative audit and desktop room picks**

Source checks passed. Audit query behavior and the Web interface remain unverified in staging, and desktop picks remain unverified in the native client. Migration 0084 has not been applied to staging. See [ADR 0148](decisions/0148-administrative-audit-history.md) and [ADR 0149](decisions/0149-desktop-room-media-picks.md).

**Browser input and desktop room media**

Browser permission smoke passed on staging. Second-client input, audio and filtering remain unverified. Desktop TypeScript and offline Rust checks passed. Native playback and desktop share creation remain open. See [ADR 0146](decisions/0146-shared-browser-controller-smoke.md) and [ADR 0147](decisions/0147-desktop-room-private-playback.md).

**Media upload limits**

API typechecking and compilation passed. Cross-replica and Redis outage behavior remain unverified. See [ADR 0145](decisions/0145-shared-media-upload-limits.md).

**Web shared-browser follow-up**

Staging Web start, join, playback and stop passed through a loopback SSH tunnel. Audible output, effective filtering and two-account control remain unverified. See [ADR 0144](decisions/0144-web-room-browser-playback.md).

**Social limits and desktop title colors**

Redis enforcement across replicas and native desktop title color rendering remain unverified. TypeScript, API build and offline Rust checks passed. See [ADR 0142](decisions/0142-shared-social-search-limits.md) and [ADR 0143](decisions/0143-desktop-room-title-colors.md).

**Shared room media limits**

Room token issuance and call-state reads use shared limits when Redis is configured. LiveKit and Redis runtime verification remains open. See [ADR 0141](decisions/0141-shared-room-media-limits.md).

**Shared chat limits**

Redis-backed chat limits are in source. Runtime expiry, outage behavior and concurrent enforcement remain unverified. See [ADR 0140](decisions/0140-shared-chat-limits.md).

**Shared-browser external verification**

The staged Web adapter decoded video through a UDP TURN relay in an isolated Brave/Chromium probe. The in-app browser failed to play media before the Web release. Audible output, effective filtering and external multi-user controls still need verification. See [ADR 0139](decisions/0139-shared-browser-external-media.md).

**Android device verification**

The latest debug APK was installed on the connected device. Room navigation, the chat composer and compact controls were visually inspected. Multi-user playback, calls, screen sharing and external providers still require live verification.

Older feature-specific notes retain their historical status. Current Android source and runtime limits are tracked in the [feature matrix](FEATURE_MATRIX.md#native-android-status).

**Android verification:** Physical installation and initial API readiness passed on a connected Android device. Multi-user playback, calls and other service-dependent behavior still require runtime verification. Host streams currently publish video only. Screen-share audio is opt-in through the active microphone and awaits live verification. Immediate push delivery remains open. See the [Android feature status](FEATURE_MATRIX.md#native-android-status).

**Private browser diagnostics:** On the VPS, a disposable worker ran under runsc with a read-only root, no published ports and one network. Proxy public access returned 200, loopback returned 403, and direct public access failed. Gateway rejection checks returned the expected statuses. A subsequent lookup as UID 1000 found both required extension manifests. The earlier root lookup could not access the private profile. Effective filtering remains unverified. The staging VPS enables the feature for all authenticated room members and owners, subject to room permissions and the single-worker limit. No account allowlist is configured.

This file separates build/code blockers from runtime verification tasks. Missing provider credentials or a stopped Docker service delay their respective runtime checks; they do not block source implementation. The desktop TypeScript no-emit check and Vite production build pass, and the Rust crate passes offline locked `cargo build`; Tauri packaging and runtime remain unverified.

- **YouTube provider runtime verification:** The local configured key returned an eligible video through the YouTube Data API. The in-app browser could not load the official player API, so embedded playback and synchronization remain unverified. Verify playback in a supported browser and packaged WebView, including origin/referrer behavior and error 153. Keep the key restricted to the YouTube Data API. Watch History runtime writes remain unverified (ADR 0073).

- **Shared browser runtime blocker:** The staging VPS runs the supervisor, gateway, egress, and TURN stack and enables shared browser for authenticated room members and owners (one worker, two CPUs, `1280x720@30`). Public session start/stop, gateway `whoami`, public WebSocket signaling (`101`), `runsc` worker isolation, TURN UDP/TCP allocations, proxy denials, and cleanup passed on 2026-12-26. The uBlock extension manifest is present. Headless Chromium played 1280×720 video with an audio track, unmuted locally and acknowledged navigation input using staged public static assets. A subsequent Chromium smoke captured the requested Example Domain page in the remote video and stopped cleanly. Audible output, effective filtering and comprehensive isolation remain unverified. Two-account controller revocation and member removal passed on the VPS. Production/general access stays disabled; turn the flag off if an open gate fails. See the [recovery gates](../deploy/shared-browser/VPS_RECOVERY.md).


On 2026-12-20, migrations 0000–0051 were applied to isolated `watch_verify_20261213`; Drizzle consistency passed. Separately, the local `watch` database was intentionally reset in the existing Compose container and migrated through 0052. It is disposable local preview data, not the VPS staging database. Older dated notes describe the database state at their dates.

- **Profile-photo runtime verification:** Migration 0042 is applied to the isolated verification database. Verify authenticated upload/read/remove, both block directions, PNG behavior in supported browsers, tombstone cleanup, and orphan reconciliation on a persistent `MEDIA_STORAGE_PATH` volume before treating photos as runtime-ready (ADR 0056).
- **Isolated database and Redis runtime verification:** PostgreSQL 17.12 is running in the Compose container and migrations 0000–0051 are applied to `watch_verify_20261213`; Drizzle consistency passed. The local `watch` database was separately reset and migrated through 0052 in the same container; its health endpoints return `ok`. Redis is healthy, though API queue behavior remains unverified. Full Compose behavior, feature-level authorization, concurrency, persistence, and cleanup remain unverified.
- **Media processing and private HLS runtime verification:** Source includes isolated metadata probing, HLS transcoding, bounded JPEG thumbnail generation, quota reservations, durable rendition inventory, and owner/room authorized delivery (ADR 0062–0064). The PostgreSQL and Redis Compose containers now report healthy; API queue behavior remains unverified. FFprobe is absent on the host. Migrations 0047–0049 are applied; asset backfill, Redis/queue recovery, cancellation/retry ACK fencing, processor resource/network isolation, quota transfer, rendition/thumbnail persistence, and end-to-end playback remain unverified. These are runtime-verification tasks, not missing-source blockers. Keep `MEDIA_PROCESSING_ENABLED=false` until these checks pass. Approximate FFmpeg timestamp progress is in source; verify IPC monotonicity and worker recovery at runtime (ADR 0065).
- **Android runtime verification:** The native Kotlin/Compose client builds with the local SDK and Gradle cache. No device was listed by ADB in the latest check. Install and verify on a physical device when available. LiveKit, Media3, PiP, shared-browser WebRTC, notifications and visual parity remain unverified.
- **Local-file runtime verification:** Web and Tauri now have source for local file selection, sampled matching, device playback, drift correction, subtitles, and matched-only object URL cleanup; none has been exercised in a browser or Tauri runtime. Migration 0028 is applied to the isolated verification database, and Android support is not started.
- **Web local-file host-stream runtime verification:** Web/API source uses a dedicated UUID-generation LiveKit room, owner-only publisher tokens, current-member subscriber tokens, and the active source/session snapshot; migration 0050 is applied to the isolated verification database. Browser capture/audio, authorization and source/session races, LiveKit participant revocation, and runtime cleanup remain unverified. A token whose participant has not joined may remain usable in its isolated room until its 60-second expiry. LiveKit credentials are not configured; no conversion/transcoding is implemented (ADR 0067).
- **Tauri local-file host-stream runtime verification:** Tauri Rust transport and React/LiveKit source are implemented; Rust offline compilation and TypeScript syntax-only transpilation pass. Desktop TypeScript no-emit checking and Vite production build pass, and the Rust crate passes offline locked `cargo build`; Tauri packaging and WebView runtime remain unverified. LiveKit is not configured locally, so WebView capture/audio, provider revocation, and actual bandwidth remain runtime-verification tasks (ADR 0067).
- **Message-attachment runtime verification:** Web/API source includes private streamed room/DM uploads and reads, ordered attachment IDs, current authorization, quota accounting, and cleanup reconciliation; migration 0051 is applied to the isolated database, but no tests or feature runtime checks were run. Verify upload/read/attach/delete races, block and deleted-peer access, 24-hour expiry, quota accounting, tombstone-retained files, browser rendering/accessibility, and orphan cleanup on a persistent volume (ADR 0072).
- **Desktop build/runtime status:** Windows native prerequisites and packaging have not been checked; Rust being present does not establish that a Tauri package works. Desktop React dependencies are now installed. The current `pnpm exec tsc --noEmit --pretty false` passes, but the desktop TypeScript and Vite production build pass after restoring the locked Windows binding; native Tauri packaging and runtime are still unverified. The listed UI features have not been runtime-verified. Focused capture modules passed strict targeted TypeScript checks and Rust offline locked cargo check; WebView2 camera permission, screen picker, device inventory/labels, selected-device capture, camera/screen profile output and caps, audio, remote tiles, and cleanup are unverified (ADR 0068–0071).
- **Desktop native build:** cargo check --offline --locked passes from apps/desktop/src-tauri, including the native private-library download command. This compiles the Rust app source but does not verify Windows packaging, desktop React build, or Tauri WebView runtime.
- **Desktop build status:** `apps/desktop` remains excluded from the root pnpm workspace and has its own lockfile. `pnpm install --ignore-workspace --offline --frozen-lockfile` completed with no downloads and no lockfile changes after refreshing the generated pnpm install state. `pnpm exec tsc --noEmit --pretty false` passes, and `pnpm build` passes its TypeScript and Vite production steps. Rust offline locked `cargo build` passes. Windows packaging and Tauri runtime remain unverified; installing dependencies is no longer an outstanding task.
- **Turbo workspace tooling setup (not a feature blocker):** Its Windows binary download remains too slow to complete. The workspace config exists, but Turbo task execution is unverified. Retry the 2.11.13 binary install when registry throughput permits.
- **Database behavior verification:** The isolated run applied migrations 0000–0051 cleanly and `db:check` passed. The local `watch` database was reset and migrated through 0052, but feature-level authorization, concurrency, persistence, and cleanup still need verification. VPS staging has not been migrated. Password reset reuses the `reset_password` challenge purpose in migration 0000; the reset flow and account-session listing/revocation scope, current-session protection and concurrent logout/reset behavior, outbox, notification grouping/preferences/read state, Web Push subscription ownership/outbox delivery, direct-message read positions/unread counts, indexed search, and author-only edits/deletes, room-mention recipient filtering/preferences/clear behavior, targeted-invitation permissions/expiry/block cleanup, owner-only room metadata, capacity and password updates, member removal and ban cleanup, ownership-transfer concurrency, reusable-invitation listing/revocation, locked-room join enforcement, capacity concurrency/full-room joins, history persistence/ownership/retention, media upload quota/session/part/asset constraints, room-media share authorization/revocation/range streaming and deletion cleanup, member-only room activity authorization/order/retention, personal room-favorite privacy/persistence/order, room-reaction persistence/membership/block filtering/authorization, idempotent room/direct-message replay/conflict behavior, account deletion cleanup/tombstone concurrency, room-message edit/delete authorization and cleanup, room- and direct-message reply target authorization/preview visibility, room-pin owner/member/block/deletion authorization, saved subtitle quota/authorization/rendering/cleanup, and indexed room-message search membership/block/tombstone filtering and pagination still need database behavior verification.
- **Media upload hosting:** The local storage adapters for media, profile photos, and message attachments require `MEDIA_STORAGE_PATH` on a persistent private volume and a single API process sharing that volume. Production writes require `MEDIA_STORAGE_LIMIT_BYTES`, enforced as a transaction-locked logical aggregate over stored media, upload reservations, profile photos, and message attachments. Set the cap below volume capacity and monitor disk; temporary assembly, staging, filesystem overhead, and orphan files need separate headroom. The local filesystem cannot be shared among serverless API instances; a Vercel-hosted Web proxy would still need a separate persistent API host or an object-storage adapter. Vercel Functions have request/response limits and streaming behavior that need deployment verification; do not deploy the local storage API on ephemeral serverless storage. Cross-account quota races and persistent-volume behavior remain unverified. See [ADR 0005](decisions/0005-private-media-library-limits.md), [ADR 0057](decisions/0057-room-scoped-private-media.md), and [ADR 0061](decisions/0061-aggregate-private-media-quota.md).
- **Account email delivery and timing verification:** Live mail needs a Resend API key, verified sender, HTTPS `WEB_URL`, and stable `AUTH_OUTBOX_ENCRYPTION_KEY`. The encrypted async outbox and 250 ms generic-response floor are implemented in source, but actual delivery, retry behavior, and statistical response timing have not been verified. Development manual links bypass the outbox.
- **Account export runtime verification:** The versioned export uses an authenticated, read-only repeatable-read transaction and bounded response. PostgreSQL same-account scope, snapshot consistency, 413 boundaries, and browser download behavior remain unverified; no migration is required (ADR 0043).
