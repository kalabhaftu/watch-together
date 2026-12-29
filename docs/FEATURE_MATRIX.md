# Feature matrix

**Web loop and end-of-video synchronization**

Native Web and shared YouTube playback handle drift across loop boundaries and hold finished media until the room state changes. Paused YouTube seeks use the actual timeline and a tighter tolerance. Reconnection retries include jitter. Web TypeScript passed. Browser behavior remains unverified.

**Admin workspace redesign**

Web administration provides a responsive workspace, overview metrics, service monitoring, a request-volume chart and navigation to existing management workflows. Browser layout remains unverified.

**Web room playback interruption recovery**

The Web player retains its last loaded state during transient snapshot failures and offers a sync retry. Visible rooms retry with bounded backoff, and a successful refresh clears the notice. Browser and multi-user recovery remain unverified.

**Extended direct-message reactions**

Web DMs support searchable and pasted emoji reactions. Older clients retain the six-choice list. Migration 0109 is pending application. Web/API TypeScript and Drizzle consistency passed. Runtime behavior remains unverified.

**Web linked image previews**

Room and direct chat offer opt-in previews for direct PNG, JPEG, GIF, WebP and AVIF links. Images load only after the reader chooses. Web TypeScript passed. Browser behavior remains unverified.

**Extended room reactions**

Web offers searchable and pasted emoji reactions. The API retains the legacy six-choice list and provides an extended list. Migration 0108 is pending application. Web/API builds passed. Runtime behavior remains unverified.

**Web local audio selection**

Web exposes the transcoder's audio-track choices and switches at the current position. Choices apply locally and to a newly published owner stream. Web TypeScript passed. Browser codec behavior remains unverified.

**Web torrent video selection**

Web offers local selection and owner-managed room file selection for multi-file torrents. TypeScript passed. Live peer playback remains unverified.

**Web relay handoff concurrency**

Relay setup can be cancelled while it is preparing.

Web avoids replacing a newer room source after relay preparation and avoids restoring over a newer source. TypeScript passed. Runtime concurrency remains unverified.

**Web relay handoff**

The publishing owner loads the new room relay directly after publication. Web production compilation passed. Live playback remains unverified.

**Web and API build readiness**

The Web production build and API compilation pass with the locked dependencies. Web uses the configured Webpack build and keeps WebTorrent external on the server. Browser and live API behavior remain unverified in this check.

**Web room relay completion**

Web releases the capture after the source ends and offers to restore the local source. Web TypeScript passed. Runtime relay behavior remains unverified.

Android source follows Web discovery scrolling and compact catalog controls, library action menus, history resume labels, upcoming screenings, invitation metadata and grouped notification actions. Device layout and settings behavior remain unverified.

Android source includes phone room-header icon actions, pending-request blocking, labeled playback settings, screen-audio gain, and a MediaCodec HLS conversion fallback. Device codec behavior and live calls remain unverified.

Android browser display quality uses the server's available presets, with a low-bandwidth fallback for older servers. Offline debug assembly, unit checks and lint passed. Runtime verification remains open.

**Android browser start options**

The room browser stage supports server-bounded duration requests and approved cloud profiles, preserving selections across uncertain starts. Runtime verification against an enabled service remains open.

**Android shared media**

Android has source for room-scoped peer file sharing, opt-in torrent playback, and authenticated HLS relay playback. The HLS publisher remuxes compatible AVC/AAC files or uses device codecs for streaming conversion. LiveKit remains available for other local videos. Cross-client operation and device support for native WebTorrent remain unverified.

**Android room controls and recovery**

Native Android includes queue filtering with original action positions, shared watchlist title edits and temporary-room extension. It also has session-scoped tab snapshots, conversation-aware alerts, direct-call output selection and optional release signing. Debug assembly and unit checks passed. Live authorization, multi-user synchronization, calls and shared-browser delivery remain unverified. See [Android acceptance evidence](ANDROID_ACCEPTANCE.md).

**Room management and queue navigation**

Web can filter queued videos by title or source. Shared watchlist title editing and temporary-room extension are authorized by the API. Room activity, room media and message attachment OpenAPI descriptions are in source. Runtime behavior remains unverified.

**Private HLS and thumbnail object storage**

The API and media worker support attempt-scoped S3 publication and authorized reads for HLS and thumbnails. Local renditions remain supported. Migration 0104 is pending application. Runtime behavior remains unverified.

**Private media originals in object storage**

The API supports optional S3-compatible storage for newly assembled private media originals. The worker verifies downloaded originals before processing. Upload staging remains local. Runtime interoperability remains unverified.

**Private attachment storage and shared-browser input**

The API offers optional S3-compatible storage for newly published message attachments and media originals. Web offers bounded ASCII text entry through the shared-browser controller channel. The updated Chromium WebRTC policy is in source. Live S3 and browser behavior remain unverified.

**Private download cache and buffering policy**

Desktop supports optional verified private-download caching with account-scoped clearing and bounded disk use. Web includes YouTube stalls in opt-in room buffering reports. Source checks passed. Native cache behavior and live playback remain unverified.

**Android private playback picture-in-picture**

Private library playback exposes native PiP for ready video. Offline assembly, unit checks, lint and installation passed. Playback and PiP still require a stored video for runtime verification.

**Direct-message retention**

The API supports optional deployment-configured message expiry, disabled by default. Expiry preserves tombstones and queues attachment cleanup. Migration 0103 is generated and unapplied. API TypeScript and Drizzle consistency passed. Runtime behavior remains unverified.

**Android message pins and notification revalidation**

Android provides shared message pins, session-scoped notification revalidation and responsive piano controls. Offline build, unit checks and lint passed. Installation and basic navigation passed on the Tecno device. Live cross-client pin updates and audio remain unverified.

**Private playback and download controls**

Web private-library playback exposes alternate HLS audio and picture-in-picture where supported. Desktop private downloads support cancellation and partial-file cleanup in source. Native and browser runtime behavior remains unverified. The API describes targeted invitations and email changes. Gateway late-upgrade cleanup is implemented in source.

API, Web and gateway TypeScript checks, desktop Vite build and offline locked Cargo check passed.

**Android call recovery and shared previews**

Android handles SDK reconnection events, previews shared links in a restricted WebView and polls active processing jobs. Offline build, unit checks and lint passed. Installation succeeded. Live call recovery and preview behavior remain unverified.

**Direct-message pins and notification revalidation**

Web and desktop implement shared direct-message pins. The API checks active friendship, limits each conversation to 50 pins, and removes pins on message deletion. Migration 0102 is pending application. Web notification pages use account-bound ETags and a bounded in-memory cache. Runtime behavior remains unverified.

**Piano keyboard layout and focus**

The shared Web and desktop piano adapts to one or two rows. Keyboard input supports F as a note and keeps playback shortcuts out of the focused piano. TypeScript and desktop Vite build passed. Device behavior remains unverified.

**Android processed sharing and activity controls**

Android supports queueing and playing eligible library uploads, automatic shared-browser connection and compact arcade controls. Offline build, unit checks and lint passed. Runtime verification of the latest APK remains open.

**Desktop microphone level and Windows signing**

Desktop source includes an outgoing microphone level control, unavailable during push-to-talk. The manually dispatched Windows packaging workflow optionally signs NSIS and MSI installers and verifies their checksums. Native audio behavior and actual certificate signing remain unverified.

**Desktop window and microphone controls**

Desktop source implements window-state persistence and visible/tray launch preferences. Windows adds opt-in global push-to-talk for connected room voice. Other desktop platforms do not offer the global shortcut. Offline locked Cargo and desktop TypeScript/Vite build passed. Installed Windows behavior remains unverified. See [ADR 0276](decisions/0276-desktop-window-and-push-to-talk.md).

**Room and guest API descriptions**

OpenAPI describes room queues and suggestions, LiveKit room/stream tokens, viewer playheads, media picks, guest room access and direct-message reactions/typing. API TypeScript passed. Runtime validators remain authoritative.

**Android room recovery and mobile controls**

Android implements compact room controls, a responsive chat composer, queue reordering, notification preferences and private playback availability handling. Offline build, unit checks and lint passed. Room navigation was checked on a physical device. Live stream playback remains unverified after a network connection failure.

**Activity stage controls and piano**

Activity stages use compact toolbar actions on Web and desktop. Piano supports octave navigation across 88 notes on Web, desktop and Android. Web and desktop share the arcade board. Runtime layout and audio verification remain open.

**Desktop system notifications**

Windows has an opt-in native toast path for installed builds with a matching Start menu shortcut. It respects notification preferences and uses generic text. Delivery on an installed system remains unverified. See [media compatibility](MEDIA_COMPATIBILITY.md) for playback limits by platform.

**Processing failure diagnostics**

Web admin service health displays bounded failure categories and timestamps from the authorized API. The contract accepts older responses without the breakdown. API and Web typechecks passed; runtime behavior remains unverified.

**Release preparation**

Manual workflows are defined for Windows installers and Web/API bundles. Supervisor build coverage is included in container CI. Workflow execution, installation and activation remain unverified.

**Processed room media and export contracts**

Web and desktop room sharing supports ready processed non-native videos through authenticated HLS. The API enforces ownership and rendition availability. OpenAPI includes versioned account-export response schemas. API, Web and desktop TypeScript and offline Cargo checks passed. Runtime behavior remains unverified.

**Desktop room recovery and private playback**

Desktop supports queue endpoint moves, authenticated room presence, realtime playback and queue invalidations with polling fallback, processed private-library HLS, and reaction recovery. Desktop and Web TypeScript and offline desktop Cargo checks passed. Native runtime behavior remains unverified.

**OpenAPI coverage**

The API document includes expanded request and response schemas for identity, rooms, messages, media, calls and provider search. Uncovered operations remain marked partial.

**Android chat, playback and watchlist parity**

Native room moderation, pin toggles, older-message reactions, deferred multi-file room and DM attachments, unified media entry, local volume, playback diagnostics, video-sized PiP, genre browsing, discovery privacy and export v10 are in source. Authorized watchlists use conditional reads and account-scoped in-memory snapshots. Offline assembly, unit checks and lint passed. The final APK rebuilt after warning cleanup. Live behavior remains unverified.

**Readiness and privacy**

API readiness includes configured Redis rate limiting. Upload completion coordinates replicas, room mention acknowledgment follows explicit reads, and hidden presence is redacted. See [ADR 0274](decisions/0274-readiness-and-upload-coordination.md).

**Private playback and message recovery**

Web private playback supports processed HLS for non-native originals. Direct-message reads acknowledge returned pages, and Web room reactions reconcile after reconnection. API session and profile lookup use one query. See [ADR 0273](decisions/0273-session-profile-snapshot.md).

**Queue controls and recovery**

Web supports moving queue items to the first or last position. The API and worker handle queued cancellation without requiring Redis removal. Shared-browser status reconciliation uses the supervisor API. See [ADR 0272](decisions/0272-shared-browser-status-recovery.md).

**Database pool monitoring**

The web-only service-health view exposes instance-local pool counters. Desktop supports unified notification preferences. Web room playback resynchronizes after event-stream connection and network recovery. See [ADR 0271](decisions/0271-database-pool-monitoring.md).

**Unified notification preferences and admin activity**

The Web preferences panel uses the unified authenticated API. The Web admin overview includes active-room counts. Call retry scheduling and upload-expiry cleanup have additional recovery safeguards. See [ADR 0269](decisions/0269-unified-notification-preferences.md) and [ADR 0270](decisions/0270-admin-active-room-count.md).

**Android room and client parity batch**

Native room stages retain composition across view changes, with stable keyboard sizing and an adjustable expanded conversation pane. Account, notifications, discovery, invitations, watchlist queue actions and direct-message controls were expanded. Direct messages prefer authenticated Socket.IO with SSE fallback. Offline assembly, unit checks, lint and installation passed. Live interactions remain unverified.

**Configurable HLS targets and conditional watchlists**

Processor bitrate targets are configurable within validated bounds. Web watchlist views can revalidate authorized lists without receiving an unchanged body. See [ADR 0267](decisions/0267-configurable-hls-targets.md) and [ADR 0268](decisions/0268-conditional-watchlists.md).

**Discovery privacy and realtime recovery**

The API supports username-search opt-out for registered accounts. Web and desktop expose the setting and v10 export includes it. Socket.IO recovery can upgrade an authorized SSE fallback with bounded retries. Migration 0101 is required. See [ADR 0266](decisions/0266-username-discovery-privacy.md).

**Low-bandwidth connection handling**

Web connection estimates share a single probe and pause while hidden. The public offline shell supports bounded recovery retries without storing private pages or API responses. API gzip is limited to public OpenAPI JSON. Source typechecks passed; live recovery remains unverified.

**Reference comparison**

See the [source comparison](REFERENCE_SOURCE_COMPARISON.md) for implemented workflows and differences. It does not establish runtime parity.

**Android adaptive room navigation**

Room stage and side controls adapt to measured text width and font scale, with icons and accessible names retained in compact layouts. Offline debug assembly and device installation passed. Visual inspection remains open.

**Android deletion schedules and browser search**

Native private-library controls support scheduled deletion and cancellation. Shared-browser navigation supports address entry and a locally saved search provider. Offline debug assembly and installation passed; live behavior remains unverified.

**Media processing host preflight**

The Linux preflight checks configuration and filesystem metadata. Container health and end-to-end processing remain unverified on staging. See [ADR 0263](decisions/0263-media-processing-host-preflight.md).

**Adaptive room toolbar labels**

Web room stage controls use responsive full, short and phone icon labels. See [ADR 0265](decisions/0265-adaptive-room-toolbar-labels.md).

**Room toolbar and catalog artwork**

Web room toolbar reserves fullscreen space. Web and desktop catalog artwork uses 480px and 1200px WebP variants with lazy loading. See [ADR 0264](decisions/0264-room-toolbar-and-catalog-artwork.md).

**Shared browser viewport and startup**

Web provides a fitted shared-browser display and a per-device search choice. Managed extension startup behavior requires live worker verification. See [ADR 0263](decisions/0263-shared-browser-viewport-and-startup.md).

**PostgreSQL transaction query ordering**

API transaction-bound export, room capacity, screening and account-deletion queries run sequentially on their shared connection. Live behavior remains unverified. See [ADR 0262](decisions/0262-postgres-transaction-query-ordering.md).

**Android microphone level**

Native call settings expose microphone attenuation from 0–100%. The input callback preserves the separate device-audio mix. Offline debug assembly and installation passed. Audible output and screen-share mixing require a live call.

**Private media recovery tooling**

Database and private-media recovery procedures are documented. Media restore requires a verified manifest and a new isolated destination. Real recovery remains unverified. See [ADR 0261](decisions/0261-private-media-recovery.md).

**Web private-library drag and drop**

Web supports dropping a single video into the private library upload area. Upload validation, progress and recovery use the existing upload flow. Browser interaction remains unverified.

**Private media deletion schedules and HLS stream copy**

Web supports opt-in per-video deletion schedules. The API owns authorization and retryable cleanup. Desktop and Android accept the schedule field. HLS processing can copy compatible video after bounded validation, with encoding fallback. Live behavior remains unverified. See [ADR 0258](decisions/0258-private-media-deletion-schedule.md) and [ADR 0259](decisions/0259-hls-stream-copy-eligibility.md).

**Android recent participants**

Friends includes a Recent tab with last-seen dates, profile avatars, relationship states and friend requests. The list is refreshed on entry and cleared when leaving. Debug assembly and device installation passed. Live privacy and request behavior remain unverified.

**Staging source release**

Staging runs API, Web and shared-browser supervisor from `8afd8174` with migrations `0094`–`0097` applied. Versioned API, OpenAPI, authenticated Socket.IO WebSocket connection and shared-browser session start/signaling/cleanup passed. Later commits are not deployed; browser UI, audible output, effective filtering, isolation and revocation remain unverified. See [ADR 0257](decisions/0257-staging-source-release.md).

**Low-bandwidth HLS profiles**

The processor supports 144p and 360p for newly processed media. Web, desktop and Android recognize the profiles and expose quality selection. Existing assets retain their current renditions. Live playback remains unverified. See [ADR 0256](decisions/0256-low-bandwidth-hls-profiles.md).

**Android shared-browser touch input**

Authorized controllers can click, drag, scroll and right-click on touch devices. The native viewer retains mouse and wheel input. Offline assembly passed; live input remains unverified.

**Android public browser gateway**

The native viewer accepts only a validated HTTPS gateway origin and a short-lived, path-scoped HttpOnly grant. A debug build also permits loopback HTTP. Offline checks passed; live gateway behavior remains unverified.

**Recent participants**

Friends now lists recent visible co-participants without exposing room identifiers. API filters guests, hidden presence and blocked accounts, retains records for 30 days and cleans up on block or deletion. Migration 0098 is required. See [ADR 0254](decisions/0254-recent-participants.md).

**Web microphone level**

Room calls now offer a per-call microphone attenuation control using a LiveKit audio processor. It leaves screen and playback audio unchanged. Live audio behavior remains unverified. See [ADR 0255](decisions/0255-web-microphone-level.md).

**API call, social and administration schemas**

Generated schemas cover direct calls, friends, blocks, presence, media processing and admin operations. Served delivery remains unverified. See [ADR 0253](decisions/0253-call-social-admin-openapi.md).

**Android cached-session and chat focus**

Cached sessions retain the app layout during transient verification failures and retry with backoff. Room chat brings the composer into view on focus. Offline checks passed and the updated APK was installed on the Tecno.

**Android incoming camera voice priority**

Android offers an optional incoming-camera pause and recovery control. It tracks and restores only subscriptions it paused, including new camera publications. Offline assembly passed. Live behavior remains unverified. See [ADR 0248](decisions/0248-web-voice-priority.md).

**Desktop shared-browser viewer**

Desktop includes a loopback gateway bridge and Neko viewer with media-ready controller input, navigation, audio and grant renewal. Desktop and Web builds and offline Cargo check passed. Live media and input remain unverified. See [ADR 0252](decisions/0252-desktop-shared-browser-viewer.md).

**Android automatic audio fallback**

Supported first-party HLS players offer session-local automatic audio fallback using Android link bandwidth estimates. Manual quality selection disables it. Offline assembly passed; live behavior remains unverified. See [ADR 0246](decisions/0246-web-automatic-audio-fallback.md).

**Watchlist OpenAPI**

OpenAPI describes personal and room watchlist operations with separate item shapes. API build passed; served delivery remains unverified. See [ADR 0250](decisions/0250-watchlist-openapi.md).

**Web voice priority**

Incoming camera video can be paused automatically during sustained poor browser estimates. The opt-in control restores subscriptions after recovery. Live behavior remains unverified. See [ADR 0248](decisions/0248-web-voice-priority.md).

**Watch-history OpenAPI**

Schemas cover list, record, remove and clear. API build passed; served delivery remains unverified. See [ADR 0249](decisions/0249-watch-history-openapi.md).

**Android system status bar and outbox recovery**

The native window uses the system status bar. Room chat and direct messages retry transient failures with account verification and bounded attempts. Offline build, unit checks and lint passed. See [ADR 0243](decisions/0243-web-outbox-identity-recovery.md).

**Discovery OpenAPI coverage**

Discovery OpenAPI now describes all five discovery operations, including bounded responses and query parameters. API typecheck and build passed. Served delivery remains unverified.

**Web automatic audio fallback**

Room and private-library HLS players offer opt-in audio fallback for supported Watch playlists. Browser estimates drive switching, and manual quality selection disables it. Live behavior remains unverified. See [ADR 0246](decisions/0246-web-automatic-audio-fallback.md).

**Android shared-browser media progress**

The native viewer monitors local video progress and gates remote input during stalls. A reconnect action is available after failure. Offline build, unit checks and lint passed. Live WebRTC recovery remains unverified. See [ADR 0242](decisions/0242-shared-browser-media-recovery.md).

**Account audio-only playback preference**

Web, desktop and Android support an account-synchronized Audio only preference for authorized first-party HLS audio playlists. Manual player choices remain available. Unsupported sources retain video, with a low-quality target where available. Live playback and data savings remain unverified. See [ADR 0245](decisions/0245-account-audio-only-preference.md).

**Web outbox identity recovery**

Room and direct-message outboxes retry transient identity failures while online and visible. Web typecheck, build and asset budgets passed. Live recovery remains unverified. See [ADR 0243](decisions/0243-web-outbox-identity-recovery.md).

**Shared-browser media recovery**

The Web viewer detects stalled playback and recovers when connected media progresses. Web typecheck, build and asset budgets passed. Live recovery remains unverified. See [ADR 0242](decisions/0242-shared-browser-media-recovery.md).

**Android shared-browser credential renewal**

Foreground renewal retries transient errors before expiry and disconnects on a failed role change or permanent error. Offline assembly, unit checks and lint passed. Live behavior remains unverified. See [ADR 0239](decisions/0239-shared-browser-credential-renewal.md).

**Web installation guidance**

Help exposes the browser install prompt when available and explains manual installation. Web typecheck, build and asset budgets passed. Browser installation remains unverified. See [ADR 0241](decisions/0241-web-install-guidance.md).

**Desktop playback completion and SSE schemas**

Desktop native and YouTube players use the owner-authorized completion operation. OpenAPI includes per-event schemas for room and direct-message streams. Desktop TypeScript and offline Cargo check and API build passed. Runtime delivery remains unverified. See [ADR 0240](decisions/0240-desktop-completion-and-event-schemas.md).

**Android playback completion**

The room owner reports native video and YouTube completion through the revision-checked API. Queue advancement and final-item pause use identified requests. Offline assembly, unit checks and lint passed. Live multi-client behavior remains unverified. See [ADR 0238](decisions/0238-web-playback-completion.md).

**Shared-browser credential renewal**

Web retries transient renewal failures while the current grant remains valid. Expiry and failed role changes disconnect the viewer. Web typecheck, build and asset budgets passed; live behavior remains unverified. See [ADR 0239](decisions/0239-shared-browser-credential-renewal.md).

**Web playback completion**

Web native and YouTube playback advance the next valid queue item or pause at the end through the owner-authorized API. Device consent remains per source. API and Web builds, Web typecheck, desktop TypeScript and Web asset budgets passed. Live multi-client behavior remains unverified. Other clients need separate integration. See [ADR 0238](decisions/0238-web-playback-completion.md).

**Playback clocks, supervisor recovery and notification API descriptions**

Web playback uses a monotonic time source and discards stale offset samples after a large clock step. Linux supervisor state locking uses a kernel-held flock that releases after a crash. Existing legacy lock files require a one-time operator migration. Notification and Web Push OpenAPI schemas cover existing operations. API and supervisor builds, Web typecheck and production build, and Web asset budgets passed. Live clock changes, Linux lock migration and served OpenAPI remain unverified. See [ADR 0235](decisions/0235-web-monotonic-playback-clock.md), [ADR 0236](decisions/0236-linux-supervisor-state-lock.md) and [ADR 0237](decisions/0237-notification-openapi.md).


**Web guest-room recovery and screening API descriptions**

Guest rooms retry transient failures with backoff, disable controls during reconnect, and clear cached room media after prolonged failed revalidation. Native guest video corrects drift and guards play attempts. OpenAPI now describes screening list, create, RSVP and cancel operations. API and Web builds, Web typecheck and asset budgets passed. Live guest reconnection and generated document delivery remain unverified. See [ADR 0234](decisions/0234-guest-room-recovery.md).


**Room buffering pauses**

Room owners can opt into pausing playback when a signed-in member’s native Web video buffers for a sustained interval. The API checks recent room presence and the playback revision, and limits pauses to once per minute. Resuming is manual. API and Web typechecks and builds, migration consistency and Web asset budgets passed. Live interaction remains unverified. See [ADR 0233](decisions/0233-room-buffering-pause.md).

**Web playback synchronization recovery**

Paused native video seeks to the authoritative position and stale play promises cannot replace current playback feedback. Web typecheck and production build passed. Browser behavior remains unverified See [ADR 0232](decisions/0232-web-playback-recovery.md).

**Media worker cancellation recovery**

The worker bounds its wait for an isolated processor acknowledgement and reconciles abandoned acknowledged attempts. Worker typecheck and build passed. Live recovery remains unverified See [ADR 0231](decisions/0231-media-worker-cancellation.md).

**Shared-browser read-only health checks**

Supervisor health checks verify existing networks and policy volumes without recreating missing resources. Typecheck and diff checks passed. Live Docker behavior remains unverified See [ADR 0230](decisions/0230-read-only-browser-health.md).

**Web player volume shortcuts**

With the player focused, M toggles local mute and the up and down arrows adjust volume for native video and YouTube playback. Web typecheck, production build and asset budgets passed. Keyboard interaction remains unverified. See [ADR 0229](decisions/0229-player-volume-shortcuts.md).

**Web host-stream volume**

The player volume control now targets the separate host audio element. Browser autoplay still requires an explicit enable action when blocked. Web typecheck, build and asset budgets passed. Live audio behavior remains unverified. See [ADR 0228](decisions/0228-host-stream-volume.md).

**Media library API documentation**

OpenAPI describes media uploads, byte-range playback and downloads, HLS assets and shared subtitles. The generator supports binary media types, headers and range responses. API typecheck and build passed. Runtime document delivery remains unverified. See [ADR 0227](decisions/0227-media-openapi.md).

**Shared-browser API documentation**

The generated OpenAPI document now describes browser start, status, control, stop and join responses. Join credentials remain in an HttpOnly cookie. API typecheck and build passed. See [ADR 0226](decisions/0226-shared-browser-openapi.md).

**Web touch seeking**

Local room video supports authorized touch double-taps and horizontal swipes to seek. Web typecheck, production build and asset budgets passed. Touch interaction remains unverified on devices. See [ADR 0225](decisions/0225-web-touch-seek.md).

**Web video diagnostics**

Local HTML video playback shows a delayed buffering indicator and offers decoded dimensions, duration, buffered time, playback speed and frame counts in player settings. Web typecheck, production build and asset budgets passed. Browser behavior remains unverified. See [ADR 0224](decisions/0224-web-video-diagnostics.md).

**Realtime handshake limits**

Socket.IO now bounds Engine.IO connections before upgrade and times out incomplete namespace connections after 10 seconds. API typecheck and build passed. Runtime behavior remains unverified. See [ADR 0222](decisions/0222-room-socket-io.md).

**Socket.IO direct messages**

Web inbox, conversation and call wake-ups now prefer authenticated Socket.IO with SSE fallback. API and Web typechecks and builds passed, along with Web asset budgets. Live delivery and revocation remain unverified. See [ADR 0223](decisions/0223-direct-message-socket-io.md).

**Socket.IO room updates**

The API and Web source now support authenticated Socket.IO room updates with authorized SSE fallback. API and Web typechecks, production builds and Web asset budgets passed. Live upgrades and revocation remain unverified. See [ADR 0222](decisions/0222-room-socket-io.md).

**Web request correlation**

Account, room, direct-message and notification proxies relay validated API request IDs on normalized responses. Web typecheck, build and asset budgets passed. Live forwarding remains unverified. See [ADR 0221](decisions/0221-web-request-correlation.md).

**HTTP request correlation**

The API generates a request ID for each request and includes it in response headers and server-error events when available. API typecheck and build passed. Streaming headers and proxy propagation remain unverified. See [ADR 0220](decisions/0220-http-request-correlation.md).

**Local browser performance diagnostics**

The connection page can observe document navigation and rendering timings locally on request. Web typecheck, production build and asset budgets passed. Browser behavior and representative device measurements remain unverified. See [performance](PERFORMANCE.md).

**Event stream API documentation**

OpenAPI identifies the room and direct-message responses as server-sent event streams. API build and typecheck passed. Live event delivery remains unverified. See [ADR 0219](decisions/0219-event-stream-api-schemas.md).

**Account and room API schemas**

OpenAPI now describes account authentication responses and room list, creation, joining and detail responses. API build and typecheck passed. Live responses remain unverified. See [ADR 0218](decisions/0218-identity-room-api-schemas.md).

**Error tracking:** API server errors produce bounded JSON log events with correlation IDs. Build and typecheck passed; log collection remains unverified. See [ADR 0217](decisions/0217-http-error-events.md).

**Versioned clients:** Web and desktop source use `/v1`; Android uses legacy routes. Builds and offline Rust checking passed. Live migration remains unverified. See [ADR 0216](decisions/0216-versioned-client-transports.md).

**API versioning:** Public routes support `/v1` and legacy paths. The OpenAPI document advertises both. Client migration remains open. See [ADR 0215](decisions/0215-versioned-api-boundary.md).

**Message API documentation:** Room and direct-message schemas are included in the generated OpenAPI document. Build and typecheck passed. See [ADR 0214](decisions/0214-message-api-schemas.md).

**Web asset budgets:** CI checks gzipped static assets against route budgets. Local artifact checks passed. Browser performance remains unmeasured. See [performance](PERFORMANCE.md).

**Database recovery:** Backup and isolated restore commands are available with digest and destination guards. Syntax checks passed; a restore exercise remains open. See [recovery instructions](DATABASE_RECOVERY.md).

**Rate limits:** API mutation and administrative limits use the shared Redis limiter when configured. Build and typecheck passed; Redis failure and multi-instance behavior remain unverified. See [ADR 0211](decisions/0211-shared-api-rate-limits.md).

**CI:** Platform build and security workflows are configured without publishing. GitHub execution and signed releases remain unverified. See [CI](CI.md).

**Android selected files:** Room and direct-message attachments and library subtitle files are read with size limits. Offline assembly, unit checks and lint passed, and the APK installed. File-picker interaction remains unverified.

**OpenAPI:** The API generates route documentation with cookie security and selected schemas. Build and local document inspection passed. Remaining schema coverage is partial. See [ADR 0209](decisions/0209-generated-openapi.md).

**Desktop notifications:** Media and security alerts, preferences and export v9 are implemented in source. Build and offline Cargo check passed; interactive behavior remains unverified. See [ADR 0208](decisions/0208-desktop-notification-parity.md).

**Android push backend:** Optional FCM delivery and authenticated Android registration are in source. The app fetches content through its current session and attempts token removal on sign-out. Offline Android assembly, unit checks and lint passed. Live delivery requires Firebase configuration and remains unverified. See [ADR 0207](decisions/0207-android-push-backend.md).

**Room chat retention:** Optional configured expiry preserves reported messages and message sequence tombstones. It defaults to disabled. Typecheck and migration consistency passed. Runtime cleanup remains unverified. See [ADR 0206](decisions/0206-room-chat-retention.md).

**Operational retention:** Terminal email and push outbox cleanup is configurable from 1 to 365 days, defaulting to 30. Pending jobs and user content are excluded. API build and typecheck passed. Runtime cleanup remains unverified. See [ADR 0205](decisions/0205-operational-outbox-retention.md).

**Notification staging release:** API and Web builds exist on the VPS and migrations 0092 and 0093 are applied. The previous services remain active. New notification delivery is unverified. See [ADR 0204](decisions/0204-notification-staging-release.md).

**Account security notifications:** API and Web source support password-reset and confirmed-email-change alerts, an account preference, generic push and export v9. Older export versions omit security alerts. API and Web builds, typechecks and Drizzle consistency passed. Runtime delivery remains unverified. See [ADR 0203](decisions/0203-account-security-notifications.md).

**Media processing notifications:** API, worker and Web source support an owner-scoped completion alert, a preference, generic push delivery and account export v8. Builds and Drizzle consistency passed. Migration 0092, real transcoding and push delivery remain unverified. Older export versions omit the new notification kind. See [ADR 0202](decisions/0202-media-processing-notifications.md).

**Staging Web room calls:** Two Chromium profiles received bidirectional audio with nonzero energy and playing audio elements. Owner camera video rendered for the member and cleared on stop. Owner departure disconnected the member. Synthetic devices were used. Physical devices, screen sharing, direct calls and network recovery remain unverified. See [ADR 0201](decisions/0201-staging-room-call-verification.md).

**Media processing dispatch:** PostgreSQL accepts the grouped dispatch query. The isolated processor continues polling after each result. Typechecks and Compose configuration validation passed. VPS transcoding remains disabled and unverified. See [ADR 0200](decisions/0200-media-processing-dispatch.md).

**Shared-browser staging:** Chromium decoded video over UDP TURN and visibly loaded the requested page. Two-account controller assignment and revocation passed. Audible output and effective filtering remain unverified. See [ADR 0199](decisions/0199-staging-port-and-browser-navigation.md).

**Android network security:** Debug and release use system trust and restricted cleartext rules. Cloud backup and device transfer exclude app data. Device behavior remains unverified.

**Android room chat layout:** Host-stream configuration opens from the player title row in settings, leaving more room for chat. Composer action icons follow the Web treatment. Device layout remains unverified.

**Android room stage navigation:** Direct stage controls use compact icons on narrow screens. Offline build and lint passed. Device layout remains unverified.

**Android activity catalog artwork:** Web Watch illustrations are packaged as local WebP resources for activities and room tools. Offline build and lint passed. Device layout remains unverified.

**Shared contract builds:** Runtime imports resolve in the Linux Web and API production builds. Related TypeScript checks passed. See [ADR 0198](decisions/0198-shared-contract-bundler-resolution.md).

**Web DASH data saver:** Automatic selection follows account and network quality caps, with manual overrides. TypeScript passed. Live playback remains unverified. See [ADR 0197](decisions/0197-web-dash-data-saver.md).

**Web event stream recovery:** Room and direct-message streams retry terminal failures with bounded backoff and jitter. TypeScript passed. Live recovery remains unverified. See [ADR 0196](decisions/0196-web-event-source-recovery.md).

**Web room private HLS fallback:** The player can recover from a first-party HLS failure using the authenticated original file on that device. TypeScript passed; live recovery remains unverified. See [ADR 0195](decisions/0195-web-room-private-hls-fallback.md).

**Room media source stability:** The API chooses a ready HLS master or original file at queue selection and persists it for the playback revision. API TypeScript passed; live multi-client transitions remain unverified. See [ADR 0194](decisions/0194-stable-room-media-source.md).

**Web playback clock:** Recent measured request round trips inform the server clock offset. Stale empty snapshots no longer clear a loaded source. TypeScript passed; live network behavior remains unverified. See [ADR 0193](decisions/0193-web-playback-clock-and-ordering.md).

**Desktop room read receipts:** Chat advances read positions when the latest messages are visible and shows author-only read counts. TypeScript and offline Cargo checks passed. Native multi-account behavior remains unverified. See [ADR 0192](decisions/0192-desktop-room-read-receipts.md).

**Desktop HLS audio only:** Room and private library playback offer local audio-only switching for authorized first-party HLS with separate audio playlists. TypeScript checks passed. Native WebView playback and network savings remain unverified. See [ADR 0191](decisions/0191-desktop-hls-audio-only.md).

**Desktop private HLS:** The library and room player prefer authorized HLS with original-file fallback. Desktop TypeScript, Vite and offline Cargo checks passed. Native WebView playback and revocation remain unverified. See [ADR 0190](decisions/0190-desktop-private-hls.md).

**Shared-browser start replay:** Web retains the request ID for uncertain start failures and handles terminal responses. Live recovery remains unverified. See [ADR 0189](decisions/0189-web-shared-browser-start-replay.md).

**Web settings navigation:** Existing settings link to room cover, join and moderation pages. Subtitle managers link to the authorized search pages. Browser behavior remains unverified. See [ADR 0188](decisions/0188-web-room-settings-navigation.md).

**Web room read counts:** Recent authored messages show the authorized read-through count in the existing heading. Live verification remains open. See [ADR 0187](decisions/0187-web-room-read-count-display.md).

**Room source examples:** Web can select a WebM or HLS example before playing or queueing it. External host playback remains unverified. See [ADR 0186](decisions/0186-room-example-sources.md).

**First-party HLS audio only:** Manual Web switching is in source for first-party VOD with separate audio. Typechecks and migration consistency passed. Native HLS, external/live sources, automatic fallback and other clients remain open. See [ADR 0185](decisions/0185-first-party-hls-audio-only.md).

**Shared room and social limits:** API source uses Redis-backed fixed-window limits when configured, with separate bucket indexes per scope. Cross-replica and outage behavior remain unverified. See [ADR 0184](decisions/0184-shared-room-social-limits.md).

**Shared-browser overlapping grants:** API and gateway source supports bounded overlapping grants and grant-specific Neko identities. Typechecks passed. Live multi-tab and permission verification remains open. See [ADR 0183](decisions/0183-shared-browser-overlapping-grants.md).

**Conditional Web queues:** Authorized proxy responses support content-hash revalidation without sending unchanged queue bodies. Web typechecking passed. Live verification remains open. See [ADR 0182](decisions/0182-conditional-web-queue-requests.md).

**Web build asset cache:** Requested public immutable Next.js assets are cached within size and entry limits. Private data is excluded. Browser cache and offline behavior remain unverified. See [ADR 0181](decisions/0181-public-build-asset-cache.md).

**Desktop playback replay:** Playback commands and queue advancement support identified retries in source. TypeScript and offline Rust checks passed. Live replay remains unverified. See [ADR 0175](decisions/0175-playback-request-replay.md).

**Shared-browser credential renewal:** Web and Android renew grants on observed role changes and before renewable grant expiry. Typechecking passed. Live media recovery and multiple-tab behavior remain unverified. See [ADR 0180](decisions/0180-browser-credential-renewal.md).

**Shared-browser worker health**

The supervisor classifies failed lease and reconciliation gates in rate-limited logs. Live Docker verification remains open. See [ADR 0179](decisions/0179-worker-health-diagnostics.md).

**Shared-browser remote media**

The Web SDK patch combines incoming audio and video tracks even when signaled separately. Live audio delivery and autoplay remain unverified. See [ADR 0178](decisions/0178-neko-remote-media-tracks.md).

**Shared-browser gateway activity**

The gateway reconciles activity across pending handshakes and registered connections. Failed handshakes do not deactivate other viewers. Concurrent staging behavior remains unverified. See [ADR 0177](decisions/0177-gateway-handshake-activity.md).

**Shared-browser egress**

Pending socket and HTTP stream errors are handled locally. Repeated public DNS answers are collapsed after validation. Live navigation and isolation verification remain open. See [ADR 0176](decisions/0176-egress-disconnect-handling.md).

**Queue playback replay**

Web and Android queue selection and advancement use the same bounded request receipts as direct playback commands. Ownership is checked before replay. Migration 0090 and live verification remain required. See [ADR 0175](decisions/0175-playback-request-replay.md).

**Playback request replay**

Web and Android member and guest commands carry request IDs for one transport retry. The API rechecks permissions and returns the current snapshot for a matching receipt. Migration 0090 and live database verification are required. Older clients retain revision checks. See [ADR 0175](decisions/0175-playback-request-replay.md).

**Playback command handling**

Authorized current-revision commands that already hold preserve the playback clock and revision. Loads and active seeks still advance the revision. Stale commands return a conflict. Live concurrency remains unverified. See [ADR 0174](decisions/0174-playback-command-no-ops.md).

**Room chat read positions**

The API exposes visible unread counts and author-only receipt counts. Web and Android mark the latest message when chat is focused and scrolled to the bottom. Android displays room unread counts and author receipts, with event refresh and polling. Migration 0089 and live verification are required. Web receipt count presentation remains to be integrated. See [ADR 0173](decisions/0173-room-message-read-positions.md).

**Android destination subtitle imports**

Library and room queue subtitle management can search and explicitly import a single-part provider result. The API checks destination authorization before consuming the download. Offline assembly, unit checks and lint passed. Live provider and quota behavior remain unverified.

**Room cover images**

Owner upload and removal and member viewing are implemented in API source. A standalone Web page is available at `/rooms/{id}/cover`. Web workspace navigation and display and live verification remain open. Android room tools support member viewing and owner changes. Migration 0088 is required. See [ADR 0171](decisions/0171-room-cover-images.md).

Room summaries expose `coverRevision` and Web provides a reusable image component. Cover changes are recorded as room-detail updates.

Invited guests can fetch the cover while their guest access remains valid. Guest workspace display and live authorization remain unverified.

**Room moderators**

Owner-assigned moderators can remove or ban ordinary members and delete their messages through server-enforced permissions. The Web moderation screen is available at `/rooms/{id}/moderation`. Android room tools support assignment, member actions and message review. Web workspace navigation remains open. Migration 0087 and live authorization require verification. See [ADR 0170](decisions/0170-room-moderator-permissions.md).

Room summaries and member details expose `isModerator` to authorized members.

**Web subtitle import screens**

Search and import pages are available for private media and room queue items. The user explicitly saves a single-part result. Web typechecking passed. Workspace links and live provider verification remain open. See [ADR 0169](decisions/0169-web-subtitle-import-screens.md).

**Android friends-only room joining**

Native room settings support owner-managed friends-only joining and warn before ending anonymous guest access. Invitation creation follows the current policy. Offline assembly, unit checks and lint passed. Live behavior requires migration 0086 and verification. See [ADR 0168](decisions/0168-friends-only-room-joins.md).

**Android cached session startup**

The app restores an encrypted profile bound to the current session cookie and revalidates it with the API. Rejected sessions are cleared and network failures offer retry. Offline assembly, unit checks and lint passed. The APK installed on the Tecno. Signed-in startup remains unverified on the locked device.

**Friends-only room joins**

The API checks friendship with the room owner on new joins and disables anonymous guests while enabled. The Web settings page and proxy are available at `/rooms/{id}/join-settings`. Web typechecking passed. Workspace navigation and live verification remain open. See [ADR 0168](decisions/0168-friends-only-room-joins.md).

**Shared-browser diagnostic safety**

Staging diagnostics check room-deletion route availability before creating resources and confirm room cleanup before deleting guests. The deployed API returned 404 for the route probe. Syntax checks passed. See [ADR 0167](decisions/0167-browser-diagnostic-cleanup-preflight.md).

**Android host file audio**

An explicit opt-in publishes decoded local-file audio through the room stream. The LiveKit clock requires microphone permission and the app replaces microphone samples before publication. Video-only streaming remains available. Offline assembly, unit checks and lint passed. Live audio delivery and synchronization remain unverified.

**Shared-browser capacity feedback**

The supervisor reports its session limit through the API to the Web proxy. Web displays a fixed capacity message. Builds and Web typechecking passed. Runtime exhaustion and cleanup remain unverified. See [ADR 0166](decisions/0166-shared-browser-capacity.md).

Docker worker exhaustion also returns capacity after successful cleanup. Counting or cleanup failures remain service errors.

**Android third-party room embeds**

Room members and guests have an HTTPS embed player and an explicit fallback for eligible links. Direct media stays in Media3. Third-party frame playback is not synchronized. Offline assembly, unit checks and lint passed. The APK installed on the Tecno. Live provider behavior remains unverified.

**Restricted Web HTTP metrics:**

The Web admin page at /admin/http-metrics exposes instance and cluster snapshots through the restricted API. It includes one-minute intervals and instance route templates. API build and Web typecheck passed. Live authorization, Redis and rendering remain unverified. See [ADR 0165](decisions/0165-web-http-metrics.md).

**Android native status bar visibility**

The app and splash themes explicitly keep the system status bar visible. Offline assembly and lint passed. The installed Tecno build displayed the system icons during startup.

**Android playback audio selection**

Room and private players expose supported alternate audio tracks and automatic selection. Media3 formats are grouped by language and label. Offline assembly, unit checks and lint passed. Live switching with processed multi-audio HLS remains unverified.

**Shared-browser isolated media check:**

Staging Chromium decoded 16 video frames over a relay and the disposable worker resources were removed. The normal Web diagnostic stalled while loading JavaScript assets, before browser controls became available. VPS loopback asset requests were fast. Audible output, destination navigation and effective filtering remain unverified. See [ADR 0156](decisions/0156-browser-second-account-video.md).

**Android subtitle search**

Room and private playback include paginated subtitle search and confirmed local loading. Downloaded tracks can be saved with confirmation to the private library or, for room owners, the current queue item. Multi-part results cannot be downloaded. Download requires the API provider and signing configuration and consumes the provider allowance. Offline assembly, unit checks and lint passed. Live provider behavior remains unverified.

**Android device performance**

Account settings include device-local low-memory mode. Discovery artwork can be shown per page or title, and room and direct chat disable off-screen prefetch in this mode. Offline assembly, unit checks and lint passed. Device interaction remains unverified after the installed app opened to the landing screen.

**Subtitle search**

The API and Web transport expose authenticated OpenSubtitles search, explicit single-part downloads and authorized imports into private media and room queues. Short-lived tickets and application budgets apply. Web client transport is available for UI integration. Static checks passed. Live provider and database behavior and Web UI integration remain open. See [ADR 0164](decisions/0164-subtitle-search.md).

**Android mobile room chat layout**

Phone chat uses a bounded history height with the composer directly below it. Expanded layouts retain the full-height side panel. Offline assembly, 11 unit checks and lint passed. The installed APK was inspected on the connected phone. Keyboard interaction remains unverified.

**Processed audio, desktop account binding and cluster metrics**

Newly processed HLS can expose up to four AAC audio tracks through the owner and room playback routes. Migration 0085 is required. Existing assets retain their original audio. Source checks passed; FFmpeg processing and live switching remain unverified. See [ADR 0163](decisions/0163-multiple-hls-audio-tracks.md).

Desktop media operations verify the expected account and API connection. TypeScript and offline Cargo checks passed. Live account switching remains unverified. See [ADR 0162](decisions/0162-desktop-library-account-binding.md).

The restricted cluster HTTP metrics endpoint uses Redis for bounded cross-replica aggregation. API checks passed. Live Redis behavior remains unverified. See [ADR 0161](decisions/0161-cluster-http-metrics.md).

**Android discovery controls**

Discovery includes compact search, poster rating badges, release dates and retryable title details. Genre browsing waits for a selection. Offline assembly, unit checks and lint passed. Device visual verification remains open.

**Android playback source switching**

Viewers can switch between a matching local file and a connected host stream. Host audio is subscribed only while host playback is active. Offline assembly, unit checks and lint passed; live switching remains unverified. Host publishing still sends video only.

**Shared-browser navigation and worker egress**

Web validates default HTTP and HTTPS ports in the staged release. A disposable worker reached the public HTTPS probe through the egress proxy and cleaned up. Chromium page loading, audio, filtering and automatic controller recovery remain unverified. See [ADR 0156](decisions/0156-browser-second-account-video.md) and [ADR 0160](decisions/0160-browser-navigation-ports.md).

**Android playback quality and ducking**

Android supports per-room opt-in voice ducking and host and viewer stream quality controls. Offline assembly, unit checks and lint passed; the APK installed on the Tecno. Live switching and audio behavior remain unverified. Host publishing still sends video only.

**Desktop subtitles and restricted metrics**

Private-library and current URL queue subtitle upload, removal and active-player selection are in desktop source. See [ADR 0159](decisions/0159-desktop-queue-subtitles.md). TypeScript, Vite build and offline Cargo checking passed. Native interaction remains unverified. The restricted API metrics response includes five one-minute intervals from the existing per-instance window. API typecheck and build passed. See [ADR 0157](decisions/0157-desktop-library-subtitle-management.md) and [ADR 0158](decisions/0158-http-metrics-time-series.md).

**Android system bars and table games**

The native window uses the standard system status bar. Table games support aiming and explicit shots with direction and power controls. Offline assembly, unit checks and lint passed. The standard status bar was visually verified on the Tecno Home screen. Live game interaction remains unverified.

**Shared-browser second-account verification**

Staging Web video decoded over a relay through an SSH tunnel. Viewer restrictions, assignment after manual reconnect and revocation passed. Navigation acknowledgement did not establish destination loading. Audio, filtering and automatic reconnect remain unverified. Native subtitle mutations now accept authenticated requests under the shared origin policy. See [ADR 0156](decisions/0156-browser-second-account-video.md).

**Android screen-share preview**

The native client has a local projection preview and explicit publication confirmation in source. Offline assembly, unit checks and lint passed. Device consent, preview and remote delivery remain unverified.

**Android player selectors**

Native playback speed, YouTube-reported speed choices, quality caps and audio tracks use compact menus. Offline assembly, unit checks and lint passed. Device and provider interaction remain unverified.

**Android catalog controls**

Catalog search and wrapping category controls follow the Web layout. The bundled activity and room-tool artwork matches the current Web artwork. Offline assembly and lint passed. The latest controls have not been inspected on a device.

**Android playback display**

The player no longer displays raw sync diagnostics. Offline assembly, unit checks and lint passed. The latest badge removal has not been inspected on a device.

**Mobile room height**

The mobile Web room empty player fits its controls and the stacked chat keeps its composer within reach above the dock. Representative Chromium layouts were checked at four viewport sizes. Real-device keyboard behavior remains unverified.

**Desktop room sharing and browser navigation**

Desktop owners can share private MP4/WebM library videos to a room queue in source. API and desktop source checks passed. Native runtime sharing remains unverified. The optional staging browser diagnostic confirmed navigation input and a manually inspected destination page on the second attempt. An earlier attempt displayed a destination-unavailable page. See [ADR 0150](decisions/0150-desktop-room-library-sharing.md) and [ADR 0152](decisions/0152-browser-navigation-diagnostic.md).

**Android room browsing and notifications**

The native client shows the standard status bar and respects system cutout insets. Narrow room panels fill the available height. Queue previews, roster refresh, YouTube live discovery with curated fallback, and search, playlist and link import views are in source. Foreground alerts use message events and periodic refresh for other notification types. Offline assembly, 11 unit checks and lint passed. The default bar was observed on the Tecno. Live multi-user delivery, media and provider behavior remain unverified.

**Administrative audit history and desktop room picks**

Web-only administration includes read-only audit history for flags, room suspension, session revocation, storage limits and browser termination. Desktop owners can manage published room picks and members can suggest them. Source checks passed. Runtime verification remains open. See [ADR 0148](decisions/0148-administrative-audit-history.md) and [ADR 0149](decisions/0149-desktop-room-media-picks.md).

**Browser controller and desktop room media**

Staging passed two-account browser permission and gateway denial checks. Desktop supports authorized playback and saved subtitle selection for room-shared private videos. Desktop share creation and native playback verification remain open. See [ADR 0146](decisions/0146-shared-browser-controller-smoke.md) and [ADR 0147](decisions/0147-desktop-room-private-playback.md).

**Shared media upload limits**

Upload creation, parts, completion and shared subtitle creation use shared limits when Redis is configured. Cancellation and deletion retain local limits. Runtime enforcement remains unverified. See [ADR 0145](decisions/0145-shared-media-upload-limits.md).

**Web shared-browser playback**

Staging Web controls started, joined and stopped a session with decoded video over UDP TURN in headless Chromium. Audio, filtering and two-account control remain unverified. See [ADR 0144](decisions/0144-web-room-browser-playback.md).

**Shared social search and desktop title colors**

Friend requests and user and message searches use Redis-backed limits when configured. Desktop members can view room title colors and owners can save or reset them. Compilation passed. Redis runtime behavior and native WebView rendering remain unverified. See [ADR 0142](decisions/0142-shared-social-search-limits.md) and [ADR 0143](decisions/0143-desktop-room-title-colors.md).

**Shared room media limits**

Room call and local-playback token limits use Redis when configured, with membership rechecked inside the token transaction. Live media remains unverified. See [ADR 0141](decisions/0141-shared-room-media-limits.md).

**Shared chat limits**

Room and direct-message writes, reactions and typing use shared limits when Redis is configured. Redis runtime verification remains open. See [ADR 0140](decisions/0140-shared-chat-limits.md).

**Android navigation and display**

Validated sessions open Home without displaying the landing page. Main lists and direct-message threads use bounded account-scoped memory caches with refresh. Tab filters and scroll positions are saved. Discovery pagination follows the result grid. The system status bar uses Watch colors and reported display-cutout insets. Guest restart and discovery scroll restoration were checked on the connected Tecno. Other devices and fresh sign-in persistence remain unverified.

Account export downloads validate the version 7 response before opening the document picker. The implementation builds and passes lint. End-to-end export delivery remains unverified.

**Web interface review**

Shared web controls and layouts were revised across discovery, social, account forms, administration, media library and watchlist. Public and signed-out layouts were checked at 320, 768 and 1280 pixels. Populated authenticated views and native pickers on touch devices remain unverified. See [Web interface review](WEB_UI_AUDIT.md).

**Android compact interface**

Room tabs, catalog and queue actions, call controls, and tool navigation use icons at narrow widths. Room and direct-message input bars share a responsive inline field. Message menus, invitation copy controls, watchlist actions and the empty player have Web-aligned presentation. The connected device showed the room composer and icon layout. Offline assembly and lint passed with no errors. Multi-user and provider-dependent behavior remain unverified.

**Web room request audit**

The Web stage includes activity browsing, catalog discovery, inline invitation copy controls and responsive conversation layout. Native quality and audio menus avoid clipping inside the player settings panel. Web typechecking and standalone layout checks passed. Live multi-user behavior and Archive playback remain unverified. See [the request audit](WEB_REQUEST_AUDIT.md).

**Shared-browser administration health**

The Web-only service-health panel reports supervisor preflight readiness, disabled configuration or unavailability. This does not verify media or filtering. Typechecks and supervisor/API builds passed. See [ADR 0138](decisions/0138-admin-shared-browser-health.md).

**Web room invitations and activity navigation**

Invite links are generated when the owner opens Invite, with configurable additional links and inline copy controls. Revocation uses a stable confirmation row. Activity controls match the toolbar and new activity navigation preserves other open stages. Catalog sizing and selector visibility have source-level fixes. Live responsive and invitation verification remains pending.

**Shared-browser access limits**

Join credentials and controller assignments have separate shared per-account limits. Controller revocation and session stop remain available independently. API typecheck and build passed. Redis outage and cross-replica behavior remain unverified. See [ADR 0136](decisions/0136-shared-browser-credential-limits.md).

**Shared-browser CPU preflight**

The supervisor checks Docker CPU capacity before worker creation and reports an invalid worker CPU setting at startup. Supervisor typecheck and build passed. This revision has not been deployed or exercised on the VPS. See [ADR 0135](decisions/0135-shared-browser-cpu-preflight.md).

**Shared access limits**

Guest creation and upgrade, room password attempts and presence heartbeats use the shared limiter when Redis is configured. Successful password checks clear the matching bucket atomically. Short invitation redemption already uses shared limits. API typecheck and build passed. Redis expiry, outages and concurrent enforcement remain unverified. See [ADR 0134](decisions/0134-shared-guest-and-room-access-limits.md).

**Private library subtitles**

Web, desktop and Android source supports selecting owner-saved WebVTT tracks during private playback. Desktop uses a revocable native capability and bounded authenticated ranges. Desktop TypeScript, offline Cargo and Vite builds passed. Native WebView behavior remains unverified. See [ADR 0137](decisions/0137-desktop-private-library-playback.md). The API restricts content to the asset owner and sends private, non-cacheable responses. API/Web typechecks and Android offline build and lint passed. Live playback and owner isolation remain unverified. See [ADR 0133](decisions/0133-private-library-subtitle-content.md).

**Android room browsing and local files:** Compact player browsing, active-activity discovery and optional validated local filenames are implemented in source. Matching-file prompts display the shared name. The updated API is required for filename support. Debug assembly passed; current lint and physical verification remain pending.

**Web player browsing:** Shared IPTV and YouTube browse headers, responsive channel cards, bottom pagination and source notes, in-player playback status, full-width search fields, native quality and audio menus, and aligned link entry are implemented in source. Web typecheck and an isolated production build passed. Live streams and responsive rendering remain unverified.

**Android parity follow-up**

Native source includes responsive room layout, Web activity artwork, drawing erasure and queued strokes, game lobbies, present-member filtering, invitation codes, chat links and notification sound preferences. Room and discovery lists use short-lived account-scoped caches. Private media playback includes resume and history, local subtitle selection and quality controls. Watchlist cards use catalog artwork when available.

Direct audio and video calls use short-lived API grants, Android device permissions, LiveKit and account-event wake-ups with polling recovery. Missed-call notifications and version 7 account export are wired. IPTV uses the paginated Web catalog and YouTube offers curated topics and the provider feed.

Live calls, media switching, projection, multi-user sync and visual parity remain unverified on the current APK. Private library subtitles can be selected locally; the private subtitle API lists metadata without a content retrieval route. Screen-share audio uses the existing microphone mix and requires device verification.

**Invitation codes and web media discovery:** Code-first invitation creation and joining retain full-link compatibility. In-player IPTV discovery has a searchable, paginated saved directory with background refresh. YouTube curated discovery works without a Data API key; popular and remote search require one. Web and desktop typechecks passed. Live streams, clipboard access and responsive rendering remain unverified.

**Direct calls**

API and shared contract support audio and video call lifecycle and capability-gated missed-call notifications. Web transport, media lifecycle, state orchestration, authenticated call-change wake-ups with polling fallback, and missed-call notification transport are implemented in source. Web call controls, incoming-call presentation and missed-call notifications are integrated in source. Android call controls and missed-call presentation are in source. Desktop source now includes incoming and outgoing calls, media controls and missed-call notifications. Web and desktop share call-state coordination. Desktop uses polling without a native call-event relay. Desktop TypeScript, offline Cargo check and Vite build passed. Live media remains unverified. The Web account download validates version 7 exports with call records. LiveKit and database behavior remain unverified. See [ADR 0132](decisions/0132-direct-calls.md).

**Web media browsing:** In-player IPTV search, categories, pagination and channel artwork use a cached server-side catalog. YouTube browsing includes discovery retry. Responsive chat and fullscreen action sizing were adjusted. Web typecheck passed; live provider and visual behavior remain unverified.

**Discovery request limits:** Per-user and global discovery limits use Redis when configured. API typecheck and build passed. Multi-instance behavior remains unverified. See [ADR 0131](decisions/0131-shared-auth-rate-limits.md).

**Account deletion:** Explicit deletion and guest clearing require transfer of all owned rooms first. The API returns a structured 409 before destructive writes. Automatic guest expiry retains its separate handoff behavior. API typecheck and build passed. Database concurrency and client guidance remain unverified. See [ADR 0044](decisions/0044-account-deletion.md).

**Room activity and navigation refinements:** Web source includes optimistic drawing with a stroke eraser, activity auto-opening, game lobby previews, shared link guidance, centered player empty states with link, file, media and invite actions, local-unload recovery, room and discovery refresh caches, clickable watchlist artwork, chat unread badges and notification sounds. New short invitation fragments retain compatibility with existing links across client readers. Multi-user behavior, browser audio permissions and native client integration remain unverified.

**Shared authentication limits:** Login, registration, verification, password reset, email changes and account settings use Redis when configured. Redis failure returns 503 before protected operations. Guest, room, invitation and presence limits remain process-local. API typecheck and build passed. Shared-browser start and status limits also use Redis when configured. Redis runtime behavior remains unverified. See [ADR 0131](decisions/0131-shared-auth-rate-limits.md).

**Realtime delivery:** Room and direct-message event relays use Redis when configured. Remote delivery rechecks access. Room streams close on relay failure and retry without reporting lost membership. Room reconciliation runs in staggered batches. Direct-message polling recovers missed wake-ups. API typecheck and build passed. Multi-instance runtime behavior remains unverified. See [ADR 0130](decisions/0130-redis-realtime-events.md).

**Android connection recovery:** The app observes default-network changes and retries the Home dashboard when connectivity returns. The updated APK reported Cellular on the connected device. Network transitions and API outage recovery remain unverified.

**Shared-browser supervisor staging release:** The active supervisor archive SHA-256 is `d816a117cf6f146b9127ec859c548540ba1d7dbac607771dcbf5e7858f566b1c`. Managed uBlock Origin Lite controls are locked in policy. Private worker start/stop and public WebSocket 101 passed, with no session resources left. The previous release is retained for rollback. Audible output and effective filtering remain unverified. Display presets still require migration 0080 and a coordinated API/Web release.

**YouTube provider quotas:** Search, playlist and eligibility counters use Redis when configured, with bounded local fallback. Configured Redis failures return 503 before provider requests. API typecheck and build passed. Multi-replica Redis behavior remains unverified. The popular feed retains its per-process cache. See [ADR 0129](decisions/0129-youtube-shared-quotas.md).

**Local room preview:** Two guests appeared in People and typed mention suggestions. Fullscreen with chat shown and hidden, local filename and fingerprint sharing, and YouTube discovery, search cards and queue import were verified locally. Local video playback started. The Web production build passed and was restarted on port 3400. Web and API typechecks passed. Local clips now stop the shared clock at the end and replay from the start. The production preview showed the corresponding playback events. Full multi-device playback remains unverified. The preview browser could not load the YouTube player API, so embedded playback remains unverified.

**Shared-browser egress classification:** The deployed proxy reports DNS and policy failures separately without destinations. Public CONNECT returned 200, loopback and unresolved destinations returned 403, and the aggregate report recorded both categories.

**Web Push device receipts:** Per-device receipts and fenced claims are implemented in API source. Migration 0081 is required. Typecheck and Drizzle consistency passed. Provider delivery and recovery remain unverified.

**Web Push subscription retention:** API source preserves subscriptions on VAPID and request errors and removes expired endpoints on 404 or 410. Typecheck passed. Live provider behavior remains unverified.

**Android device smoke (2026-12-27):** The debug APK installed and opened on a physical device. Rooms rendered and the fixed VPS health check returned Ready (ok). Multi-user media and visual parity remain unverified.

**Shared-browser input and egress diagnostics:** Staging navigation and TURN media passed, and pointer, wheel and button packets were sent. Visual pointer effects and filtering remain unverified. The deployed egress proxy passed public CONNECT and loopback-denial checks.

**Shared-browser address input pacing:** The Web client allows more time for address-bar focus and typing. Typecheck passed. A staging Chromium session reached Example Domain after the change and cleaned up successfully.

**Shared-browser cleanup recovery:** Stale container references now fall back to the managed worker name before network and volume cleanup. Supervisor typecheck and build passed. Live recovery remains unverified.

**Shared-browser Web connection deadline:** Deployed to staging with rollback through the previous Web release. Service readiness passed. Live timeout recovery, audible output and filtering remain unverified.

**Catalog artwork:** Web and desktop use 18 individual illustrated activity banners and two room-tool banners in a consistent flat style. IPTV uses the supplied SVG. Brand artwork remains unchanged. Desktop typecheck passed. Visual layout in running clients remains unverified. The new PNG assets occupy approximately 25 MB per client.

**Shared-browser connection recovery:** Web now reports a stalled peer connection after 30 seconds and recovers when it connects. Web typecheck passed. Live filtering remains unverified after an inconclusive click and a media timeout.

**Shared-browser supervisor operations:** Fixed-stage startup diagnostics and 24-hour terminal-record retention are implemented. Supervisor typecheck and build passed. Live verification remains open.

**Private room media queue safety:** The API preserves the active private share by rejecting its removal until another source is loaded. Private room-media URLs must be selected through the queue. Live behavior remains unverified.

**Desktop media directories:** Internet Archive and IPTV directory browsing now uses shared client code with Web and fills the desktop source form. Web and desktop typechecks passed. Tauri CORS, provider availability and playback remain unverified.

**Desktop shared piano:** The activity now presents a keyboard with pointer, drag and keyboard interaction and layered tones. Desktop typecheck passed. Audio, keyboard interaction and multiplayer timing remain unverified in Tauri. Notes are queued for sending with a bounded buffer and a refresh before retry. Rapid multiplayer input remains unverified.

**Shared-browser display presets:** Server default and low-bandwidth selection are implemented in Web, API and supervisor. Migration 0080 is required. Typechecks and supervisor build passed. Staging behavior remains unverified.

**Shared-browser staging:** Chromium received 1280×720 video with an audio track and displayed the requested Example Domain page. The audio control was already unmuted. Session stop and guest cleanup passed. Audible output and filtering remain unverified.

**Web catalog and drawing work in progress:** Searchable Internet Archive and IPTV directories feed the existing media link form. Archive metadata returned results locally. IPTV requests timed out in this environment. Browser access, individual streams, and CORS remain unverified. Drawing handles single-point marks and compresses long gestures. Web typecheck passed.

**Web DASH tracks:** Room and invited-guest playback now offers source-advertised video quality and audio selection. Web typecheck passed. Live switching remains unverified.

**Web room and messaging refresh:** Room options now holds guide replay. Compact stage controls, sidebar tabs, content-sized People rows, inline chat sound and timestamp actions, room and DM emoji and delivery controls, grouped image loading, camera warning expiry and stale microphone cleanup are implemented. Shared piano supports sliding input, strike feedback and layered tones. Shared YouTube playback resets queue items and retries a visible stall once. Web and desktop TypeScript checks emitted no diagnostics. Browser, mobile, permissions, network playback and multiplayer behavior remain unverified.

**Web DASH playback:** Room and invited-guest `.mpd` playback is implemented with a pinned, lazy-loaded Shaka adapter. Web typecheck and build passed. Live playback and native support remain open.

**Activity entry:** Web and desktop open selected activities without a separate create or start action. The API starts multiplayer after a six-second join window with at least two players. End, leave and replay controls are in the toolbar. Live verification remains open.

**Remote queue lists:** Web source supports user-selected HTTPS text lists for preview. Native controls and live cross-origin verification remain open. See [ADR 0125](decisions/0125-remote-queue-url-lists.md).

**Activity presentation:** Web has dedicated play controls for chess, cards, table games, words, party games and piano. Web and desktop use supplied catalog artwork and open selected activities in the media area. Desktop retains its existing individual game controls. Live multiplayer and visual verification remain open.

**Room title colors:** Web owners can set or reset the room header color. Dark colors are lightened for readability. Migration 0079 and live verification remain pending. See [ADR 0123](decisions/0123-room-title-colors.md).

**Viewer playheads:** Web/API source supports opt-in, short-lived position reports and group estimates. Redis shares reports when configured; the fallback is process-local. Live multi-user and multi-replica verification remain open. See [ADR 0128](decisions/0128-redis-viewer-playheads.md).

**Temporary rooms:** Web/API source supports fixed 24-hour expiry and owner promotion. Migration 0078 and live cleanup verification remain pending. Native controls remain open. See [ADR 0121](decisions/0121-temporary-room-lifecycle.md).

**Web activity stage:** Games, shared activities and streaming guides open in the main room media area after selection. The catalog remains a selector. Live interaction remains unverified.

**Room deletion:** Web/API source supports owner-confirmed deletion with best-effort external cleanup. Live authorization and provider cleanup remain unverified. See [ADR 0120](decisions/0120-explicit-room-deletion.md).

**Room media picks:** Web/API source supports owner-curated watchlist picks with revision checks and member queue suggestions. Migration 0077 and live verification remain pending. See [ADR 0119](decisions/0119-room-media-picks.md).

**Private room links:** Web/API source supports owner-managed slugs and member-only resolution. Migration 0076 and live verification remain pending. See [ADR 0118](decisions/0118-private-room-slugs.md).

**Web media catalog and guides:** Catalog artwork, an illustrated sharing video after provider launch, contextual tours and activity loading recovery are implemented. The running API on 3401 requires restart and live multiplayer and screen capture remain unverified. See [ADR 0112](decisions/0112-room-media-activities.md).

**Room playback activity:** Web/API source provides a bounded, member-authorized playback and queue timeline alongside chat. Migration 0075 and live pagination and scrolling verification remain pending. See [ADR 0117](decisions/0117-room-playback-activity-timeline.md).

**Room chat timestamps:** Web supports opt-in server-captured playback times with authorized batch reads. Migration 0074 and live timing and authorization verification remain pending. See [ADR 0116](decisions/0116-room-chat-playback-times.md).

**Web administration:** Username and room-prefix search, current sign-in session revocation, new-join suspension and two scoped feature flags are implemented in source. Existing room members and guest sessions remain. Live authorization and enforcement remain unverified. See [ADR 0115](decisions/0115-admin-users-rooms-and-flags.md).

**Web administration health and storage:** Restricted service health shows database readiness, queue connectivity and tracked job counts. Administrators can change the audited global storage limit within the deployment cap. Worker liveness and live enforcement remain unverified. See [ADR 0114](decisions/0114-admin-health-and-storage-limits.md).

**Web shared-browser administration:** Restricted administrators can list active sessions and request audited termination. API/Web builds and migration consistency passed. Migration 0071 and live verification remain pending. Platform administration remains Web-only.

**Shared-browser window sizing:** The staged Openbox rule maximizes Chromium. VPS inspection confirmed 1280×720 window geometry and maximized horizontal and vertical states.

**Room queue subtitles:** Web source supports owner-managed SRT/VTT uploads and removal for URL queue items, with member selection in the player. Library subtitles retain their existing path. Web production build passed; live persistence and playback remain unverified.

## Media catalog and room onboarding

| Area | Source status | Limitations |
| --- | --- | --- |
| YouTube controls | Personal Watch-only, hybrid and YouTube-only modes in Web and desktop | Requires the account settings migration. Provider availability and playback remain unverified. |
| Streaming services | Web and desktop catalog opens official sites and guides consent-based screen sharing | Capture and audio depend on browser and service permissions. DRM is not bypassed. |
| Tours | Skippable Home and room tours with replay in Web and desktop | Visual behavior remains unverified. |
| Room games and activities | Web and desktop use server-authoritative original games and shared tools | Live multiplayer and audio remain unverified. Desktop has no shared-browser stage. |
| Guest playback | Host can enable play, pause, seek and rate for invited guests | Public HTTPS media only; live invitation and provider behavior remain unverified. |

## Native Android status

| Area | Source status | Verification and limitations |
| --- | --- | --- |
| Guest playback recovery | Guest polling backs off on transient failures, clears cached media after prolonged failure, and disables controls during reconnect. Foreground native video has drift correction, volume, fullscreen and retry controls. Room playback uses monotonic clock estimates. | Offline assembly, unit checks and lint passed. The device disconnected before installation of the latest APK. Live playback and reconnect behavior remain unverified. |
| System bars and buffering pauses | The platform status bar remains visible with safe drawing insets. Room owners can configure buffering pauses and foreground Media3 playback can report sustained buffering. | Offline assembly, unit checks and lint passed. APK installed on Tecno. Visual and live multi-client behavior remain unverified; buffering requires API migration 0096. |
| Touch seeking | Authorized native room video supports five-second double-taps and bounded horizontal-swipe seeks. Embedded and hosted players retain their existing controls. | Offline assembly, unit checks and lint passed. APK installed on Tecno. Touch and live synchronization remain unverified. |
| Streaming guide | Opening a service reveals the bundled silent Web illustration, Android screen-sharing instructions and call controls. | Offline assembly, unit checks and lint passed. APK installed on Tecno. Video rendering and handoff remain unverified. |
| Guest room guide | A device-local, skippable guide introduces the room stage and account features. Guests can replay it from the room. | Offline assembly, unit checks and lint passed. APK installed on Tecno. Guide interaction remains unverified. |
| Local performance | Connection diagnostics expose opt-in window frame timing and the device low-memory setting. No measurements are uploaded. | Offline assembly, unit checks and lint passed. APK installed on Tecno. Frame reporting remains unverified on hardware. |
| API version | Public requests and private media select `/v1` after a liveness probe, with a healthy legacy fallback on 404. The browser gateway stays unversioned. | Offline assembly, unit checks and lint passed. APK installed on Tecno. The live API currently exposes only legacy routes. |
| Camera capture quality | Account defaults, automatic network estimates and per-room overrides select 180p, 360p, 540p or 720p targets. A device picker lists available cameras. | Offline assembly, unit checks and lint passed. Live capture and network changes remain unverified. |
| Room mentions | The composer suggests room members for the mention at the caret and inserts the selected username. | Offline assembly, unit checks and lint passed. Device keyboard interaction remains unverified. |
| Account-security notifications | Password and email changes appear in the feed and device alerts, with account navigation and a separate preference. Export validates version 9. | Offline assembly, unit checks and lint passed. Live delivery and export remain unverified. See ADR 0203. |
| Media notifications and export | Media completion alerts open the owned asset's processing details. The native client exposes the preference and validates account export version 8. | Offline assembly, unit checks and lint passed. Live delivery and export remain unverified. |
| Shared-browser navigation | Android waits for the WebRTC input channel, paces remote shortcuts and address entry, and rejects custom ports. | Offline assembly, unit checks, lint and bundle syntax checks passed. Live navigation remains unverified. |
| System status bar | Android renders the standard status icons. The app requests light icons on its dark background and reserves safe drawing space for system bars and cutouts. | Offline assembly, unit checks and lint passed. APK installed on the Tecno; the locked device prevented visual verification. |
| Account and guest access | Sign-in, registration, verification, recovery, guest upgrade, settings, sessions, export and deletion; link handling for account and room invitations | App Links require a configured host and hosted Digital Asset Links. Device and email delivery remain unverified. |
| Rooms and social | Browse, create, join, manage, invite, schedule and export calendar events; room activity, moderation, confirmed chat clearing, foreground presence, friends, direct messages and watchlists; skippable Home and room tours | Live permissions, presence, calendar handoff and device interaction remain unverified. Platform administration is Web-only. |
| Invited guest playback | Permission-gated play, pause, seek and rate commands for the current source, with revision checks and access-revocation handling | Offline assembly and lint passed. Live invitation, provider and device behavior remain unverified. |
| Queue suggestions and screenings | Standalone room pickers and detail screens, suggestion creation and owner approval, author removal, HTTPS text-list and pasted-link queue previews, paginated YouTube selection and atomic import, screening scheduling and RSVP | Android validates suggestion responses against the room. Text-list requests omit Watch credentials and reject redirects. Live authorization, imports and calendar export remain unverified. |
| Chat | Room and direct messages, replies, search, attachments, reactions, reports, room read receipts and unread counts, cached history and drafts across tabs, jump to latest, searchable emoji, optional server-captured room playback timestamps, playback activity timeline, opt-in background room chat sound, and an account-scoped retry outbox | Timestamp requests are batched and rechecked on resume. Activity requires migration 0075. Background network, audio and retries depend on Android scheduling. Device and live API behavior remain unverified. |
| Room media picks | Members can view picks and suggest supported items. Owners can edit and reorder picks with revision checks and add supported items to the queue. | Requires migration 0077. Live authorization and concurrent edits remain unverified. |
| Private room links | Owner link management, copying, and authenticated member link resolution | Configure the public Web origin for release links and App Links. Runtime link verification remains open. |
| Room deletion | Owner-confirmed permanent deletion with typed confirmation and uncertain-outcome handling | Live deletion and external resource cleanup remain unverified. |
| Temporary rooms | Create a 24-hour room, view its expiry and promote it to permanent as owner | Requires migration 0078. Live expiry and promotion remain unverified. |
| Room title colors | Owner RGB and hex controls, default restoration and contrast-adjusted room headers | Requires migration 0079. Live updates and device appearance remain unverified. |
| Playback | Media3 with HLS and DASH modules, room synchronization, system media session, PiP, YouTube IFrame and personal control modes, editable local-file titles, local-file queueing and matching, saved queue subtitles, quality caps, local Watch HLS audio-only selection, opt-in viewer playheads, automatic host-stream subscription and local-file publishing with optional audio | Playhead reports expire after 15 seconds and use Redis when configured, or a process-local fallback. Native playback, multi-user reporting, publishing, resource use and PiP remain unverified. Optional file audio uses a permission-gated LiveKit audio clock with microphone samples replaced. |
| Room media and activities | Searchable catalog with bundled service and activity artwork, Internet Archive and IPTV directories, YouTube search, reference source examples, official-site guides, direct call/browser entry, and server-authoritative activity controls with automatic entry | Chess has viewer-oriented squares and piece selection. Card tables show faces, player counts and turn actions. The piano supports touch sliding, octave selection and shared notes. Multiplayer, audio and visual parity remain unverified. |
| Calls and shared browser | LiveKit audio/video and consent-based screen sharing; Neko viewer with room-scoped gateway access, controller checks, remote navigation and audio controls, and server-default or low-bandwidth startup with retained request IDs for uncertain retries | Optional device audio is mixed into the active microphone on Android 10 and later and stops on mute. An isolated Brave/Chromium Web adapter probe decoded 1280-pixel-wide video over a UDP TURN relay on staging. Device audio routing, projection, full Web UI playback, audible output and filtering remain unverified. |
| Notifications | In-app feed, preferences, unread state and permission-gated periodic OS notifications with account-checked destination routing | Android scheduling is inexact. Delivery, taps and account switching remain unverified. Immediate push requires backend support. |

The Android implementation uses the existing API. Build success does not establish visual parity or live service behavior. The Android column below records current source status. Verification notes retain results from earlier milestones.

**Web playback fallback staged:** The Web client now attempts playback on loaded metadata/data for live Neko streams that may not emit canplaythrough. The VPS Web release was built and activated with a rollback override. Public Web/API health and signaling smoke passed (WebSocket 101), with the disposable session cleaned up. Actual external-browser video, audio and controller behavior remain unverified.

**Desktop room chat clearing:** Desktop now includes owner-confirmed bulk clearing through the typed Tauri command. Desktop TypeScript and offline locked Cargo checks passed. Native runtime verification remains open.

**Room chat clearing:** Web/API source supports owner-confirmed, bounded bulk deletion by username or for the whole room. Runtime verification remains open. Shared-browser extension manifest readiness is checked in source and awaits staging verification.

**Chat emoji and low-memory mode:** Web and desktop provide searchable emoji insertion in room and direct messages. Web provides device-local low-memory mode for chat overscan and discovery artwork. Interactive verification remains open. Shared-browser policy-file verification is implemented in the supervisor and awaits staging verification.

**Chat links:** Web and desktop source supports explicit HTTPS navigation in room and direct messages. No remote previews are loaded. See [ADR 0105](decisions/0105-chat-https-links.md).

**YouTube browsing and subtitle URLs:** Playlist selection and keyword search use atomic queue import on Web and desktop. Subtitle URLs load locally. Provider and interactive verification remain open. See [ADR 0102](decisions/0102-youtube-playlist-browsing.md), [ADR 0103](decisions/0103-youtube-keyword-search.md) and [ADR 0104](decisions/0104-local-subtitle-urls.md).

**Pasted queue import:** Web/API and desktop source supports atomic, owner-only link import. Interactive and concurrency verification remains open. See [ADR 0101](decisions/0101-pasted-queue-import.md).

**Help and diagnostics:** Web pages and desktop account sections cover common workflows and local connection estimates. Runtime behavior remains unverified. See [ADR 0100](decisions/0100-help-and-connection-diagnostics.md).

**Local catch-up and chat sounds:** Web and desktop source supports local catch-up for native video and YouTube and opt-in background chat tones. Runtime behavior remains unverified. See [ADR 0098](decisions/0098-local-playback-catch-up.md) and [ADR 0099](decisions/0099-background-room-chat-sound.md).

**Active invitation details:** Web and desktop source display guest-viewing permission for owners, with a legacy fallback. Runtime verification remains open. See [ADR 0097](decisions/0097-active-invite-guest-details.md).

**Desktop room details:** Invitation limits, queue reordering and screening room selection are in source. Desktop build and Cargo check passed. Native interaction remains unverified. See [ADR 0096](decisions/0096-desktop-guest-and-queue-parity.md).

**Desktop guest and queue parity:** Source includes guest entry, invite viewing and promotion, owner opt-in guest links, upgrade/clear and selected queue playback. Native runtime remains unverified. See [ADR 0096](decisions/0096-desktop-guest-and-queue-parity.md).

**Catalog room creation:** Web and desktop source supports a title-based room-name prefill. Live creation remains unverified. See [ADR 0095](decisions/0095-create-room-from-catalog.md).

**Administration scope:** Platform administration is Web-only. Desktop supports room-owner workflows without an administration interface.

**Genre browsing:** Web/API and desktop source supports movie and TV genre discovery with existing catalog actions. Live TMDB and client behavior remain unverified. See [ADR 0094](decisions/0094-discovery-genre-browsing.md).

**Platform report escalation:** Web/API source supports explicit owner escalation and restricted administrator review. Migration 0067 and runtime verification remain pending. See [ADR 0092](decisions/0092-platform-report-escalation.md).

**Voice ducking:** Web and desktop source includes opt-in, device-local playback attenuation for remote voice activity. Host streams and third-party frames are excluded. Live audio remains unverified. See [ADR 0093](decisions/0093-voice-playback-ducking.md).

**Administration overview:** Read-only Web/API source is in place with a fail-closed account allowlist. Runtime verification and management actions remain open. See [ADR 0090](decisions/0090-restricted-admin-overview.md).

**Desktop interface:** The Tauri/React client has a refreshed shell, navigation, account, library, social and room layouts. TypeScript and Vite production build passed. Native runtime and visual review remain open. Android is deferred.

**Room message reports:** Web and desktop source include member submission and owner review. Migration 0066 and runtime verification remain pending. Platform-wide administration is still open. See [ADR 0089](decisions/0089-room-message-reports.md).

**Subtitle display preferences:** Web remembers subtitle visibility, text size and contrast on the device. Subtitle files and URLs remain transient. Browser text-track behavior remains unverified.

**Direct-message reactions:** Web/API source supports authorized emoji reactions and account export v4. Migrations 0064-0065 and live verification remain pending. Desktop reaction controls are in source; native runtime remains unverified. See [ADR 0086](decisions/0086-direct-message-reactions.md).

**Desktop build:** The standalone client TypeScript and Vite production build passed. Native packaging and runtime remain unverified. Desktop source now includes screening, queue suggestions, room permissions, chat moderation, DM reactions, email-change requests and subtitle preferences. Shared-browser embedding remains open. See [ADR 0087](decisions/0087-desktop-feature-parity.md).

**Account email changes:** Web/API source supports password-confirmed requests and verification of the new address. Desktop requests use the emailed Web confirmation link. Live delivery verification remains open. Migration 0063 is required. See [ADR 0085](decisions/0085-account-email-change.md).

**Create a room with a screening:** Web source supports optional scheduling during room creation using existing APIs. Separate requests require partial-failure recovery. Interactive verification remains pending. See [ADR 0084](decisions/0084-create-room-with-screening.md).

**Room chat moderation:** Web/API source supports owner-managed chat availability and deletion of other members' messages. Migration 0062 and runtime verification remain pending. Desktop moderation controls are in source and await native verification. See [ADR 0083](decisions/0083-room-chat-moderation.md).

**Shared-browser screen presets:** Supervisor source supports an operator-selected screen preset for new workers. Per-session user quality selection and regional placement remain open. Live capture and bandwidth are unverified.

**Shared-browser navigation and security:** Web source sends guarded navigation input and offers local audio mute. Supervisor source restricts Openbox bindings and internal Chromium pages, and accepts cleanup tombstones. API idle shutdown decodes activity timestamps. API and supervisor typechecks/builds and Web production build passed. Runtime verification remains pending. See [ADR 0082](decisions/0082-shared-browser-navigation-and-hardening.md).

**Build packaging:** Web production build passed. Shared-browser supervisor and gateway builds emit explicit Node package scopes for the application and contracts. Both builds passed; the live VPS release remains unverified.

**Room creation from a link:** Web/API source supports an optional initial external video in an atomic room creation request. See [ADR 0080](decisions/0080-room-creation-from-link.md). Runtime verification remains pending.

**Room queue suggestions:** Web/API source supports member submissions and owner approval or removal under [ADR 0079](decisions/0079-room-queue-suggestions.md). Migration 0060 and runtime verification remain pending. Desktop suggestion management is not implemented.

**Shared-browser worker readiness:** Supervisor source fixes Docker object comparison, adjusts worker health polling and disables Neko's default external IP lookup. Web control now requires connected WebRTC transport and mutation timeouts accommodate worker startup. Web TypeScript checking passed. Supervisor typecheck and build passed. Live VPS verification remains pending.

**Playback permissions:** Web/API source supports owner-configured current-source controls for members. Source, queue and stream management remain owner-only. Migration 0061 and runtime verification are pending. Web production build and API typecheck/build and Drizzle consistency passed. Desktop and Android controls are not implemented. See [ADR 0081](decisions/0081-room-playback-permissions.md).

**Interface writing and typography:** Web and desktop copy and selected API messages use clearer actions and recovery guidance. Shared typography tokens now cover captions, subheadings, line heights and weights. Web touch inputs and desktop text inputs use 16px sizing. TypeScript and token generation checks passed; rendered layouts remain unverified.

**Room screenings:** Web/API source includes room-owner scheduling and cancellation, current-member RSVPs, calendar downloads and durable reminder processing. The Web command palette opens the room selector. Migration 0059 and runtime verification remain pending. Desktop screening management is in source and awaits native verification. See [ADR 0078](decisions/0078-room-screenings.md).

**Room controls follow-up:** Room-access denial clears the Web call session. The compact chat shortcut selects Chat, and narrow player layouts retain volume adjustment. Web TypeScript checking passed. Touch and LiveKit runtime behavior still require manual review.

**Shared-browser control fixes:** Gateway session cleanup and Web control acquisition now match the pinned Neko SDK behavior in source. Gateway typecheck/build and Web typecheck passed. SSH authentication blocked staging deployment. Web release and live control, media, isolation and filtering verification remain pending.

**Shared-browser startup compatibility:** Source now adapts the pinned Neko supervisor startup and removes the Chromium guest flag that disables extensions. Supervisor typecheck and build passed. Live worker, extension, isolation and media behavior remain unverified. See [ADR 0077](decisions/0077-neko-supervisor-startup.md) and the [recovery runbook](../deploy/shared-browser/VPS_RECOVERY.md).

**Shared browser runtime:** The VPS handoff reported healthy trusted services and a failed worker start caused by the six-CPU request on a four-CPU host. The supervisor source now supports a CPU setting and repairs managed network and policy-volume cleanup. The [recovery runbook](../deploy/shared-browser/VPS_RECOVERY.md) covers the next staging checks. A successful worker, signaling, TURN media, egress, extension filtering and cleanup still require VPS verification.

**Guest account automatic expiry (2026-12-25):** The API sweeps undeleted guest accounts older than 30 days at startup and every 15 minutes. Expiry reuses the account-deletion transaction to hand each owned room to its longest-standing remaining active, non-expired member or delete rooms with no eligible member, then tombstones the guest and clears its sessions. Already-expired guest members are skipped as successors, and upgraded accounts (`is_guest = false`) are never swept. API typecheck/build and Drizzle consistency passed; local API/PostgreSQL HTTP smoke tests verified deletion, handoff, expired-successor exclusion, tombstoning, upgraded-account immunity, explicit clear, and the expiry log. LiveKit cleanup was best-effort because the local provider was unreachable. No tests were added; browser/Tauri and VPS staging remain unverified.

**Room settings isolation and account lifecycle fixes (2026-12-22):** The Web room route remounts its detail view and management panels per room ID and clears stale room details while loading, so room metadata, access, capacity, password, and ownership form state cannot leak between unrelated rooms. Account deletion and guest clear no longer block on manual ownership transfer: each owned room with another active member passes to its longest-standing remaining member and owner-only rooms are deleted, with shared history preserved in transferred rooms; host-stream state is cleared; deleted rooms remove pending invitation notifications and attempt SSE/LiveKit/shared-browser supervisor cleanup after commit. Deletion and guest-clear copy still recommend transferring first and explain the consequences, and both flows hard-navigate away from the account screen after success. API/Web typechecks and production builds passed; PostgreSQL/LiveKit/browser runtime behavior remains unverified and no tests were run.

**Room media follow-through (2026-12-22):** Chat composer sizing, independently scrolling Call settings, consistent 16:9 empty/loading stages, explicit queue-vs-play actions, immediate local transport response, app-level call-media PiP, local subtitle selection, and real-time member-list refresh are wired in Web. YouTube idle/loading/error states use the same centered media mark and fill the player stage. The YouTube iframe no longer removes its outer frame’s normal 16:9 sizing; fullscreen still expands into the available room stage. The player keeps its Watch title and live-sync status visible across sources, with distinct YouTube and device unload controls in the player header. The official YouTube embed keeps native controls, including fullscreen; Watch room fullscreen is still available with chat alongside the player. Player call PiP shows up to four active camera/screen feeds at once and opens the Call media stage for additional feeds. The room-header Chat jump link is labeled on one-column layouts. The direct-message page uses the available viewport height for the conversation list/thread, with separate scroll regions and the composer anchored below history; the input limit and counter use the shared 2,000-character contract. The player identifies whether a shared local file is playing on this device or arriving as a host stream. Local host playback stream uses selectable automatic/manual profiles and publishes simulcast quality layers; viewer options are derived from the host’s advertised maximum and captured source. Firefox/Brave without Network Information API get an app round-trip estimate only, not a bandwidth estimate. Guest profiles now default online presence on. The API bootstrap now finds the repository `.env` from workspace or package invocations; the local Web proxy and API target port 3001, PostgreSQL reports ready, optional Web Push stays disabled without `VAPID_SUBJECT`, and the protected call-state route returns 401 through the Web proxy without a session. Authenticated auto-join and media-provider behavior remain runtime-unverified. No tests or automated browser checks were run.

**Playback persistence and player controls (2026-12-22):** YouTube’s Watch status and unload controls sit above its iframe and fade during idle playback, leaving the provider’s native title/settings controls unobscured and usable. Room snapshots keep the current playback position across refresh; the API saves the elapsed position before pause/rate/loop updates. Local-file queue entries store only the sampled fingerprint reference; choosing one requires a matching file on each device. Local-file bytes remain on the selecting device, so that file must be selected again after a hard reload. Typechecks are pending for this change; no browser automation or runtime test was run.

**Public landing and invite entry:** The landing page is public. The dashboard and the other app routes require an account session. Join and recovery pages use a standalone layout. Guests can access invited rooms through opt-in links. The Web production build passed.

Web guest sessions support direct HTTPS media, supported public HLS and eligible YouTube embeds. Player eligibility is checked against the active room source and current guest grant. Exhausted links remain revocable while guests are connected. Local migration 0053 applied. Signed-out browser and provider behavior remain open.

**Guest invites:** Web direct-video viewing is implemented in source with opt-in guest links and an expiring room-scoped API session. The invite form defaults its guest checkbox on, attempts to copy each created link, and leaves a selectable link when clipboard access is denied. Link-only guests cannot use account, chat, LiveKit, cloud browser or private media endpoints; promoted temporary guest accounts can join the regular member path. Migration 0053 is required. Local API verification covered one-use limits, room scoping and revocation; clipboard behavior remains unverified.

**Guest identity ladder (2026-12-21):** The landing page defaults to **Continue as guest** for a temporary guest account; `/join` offers **Watch with this link** first. Invite-link viewers in the guest room keep playback while a prompt offers **Continue with a guest account** or **Sign in**; confirming either promotes the room seat via `POST /room-guest/:id/promote` using both cookies and clears the link-only guest cookie. Guest accounts can upgrade in place via `PATCH /auth/guest` with `{email,password}` preserving user ID, rooms, memberships, history and watchlist; a pending upgraded account is excluded from friend search/requests/friendships/DMs until email verification and cannot delete the account until verified. Migration 0055 renames `is_anonymous` to `is_guest`. API typecheck/build, Web typecheck/production build and Drizzle consistency passed; migration 0055 was applied to the local `watch` preview database on 2026-12-21 and local HTTP smoke tests covered guest creation/settings, in-place upgrade + pending restrictions, verification, deletion/clear, invite-link join/view and atomic seat promotion. Interactive browser/Tauri UI, email delivery, expired/revoked/locked/full invitation conflicts, guest expiry/room-ownership cleanup and rate limiting remain runtime-unverified (ADR 0076).

**Web room controls:** Host Play on a link or queue row loads the chosen video without a second confirmation. Queue sharing from Watchlist and Library uses the existing owner-only endpoints. Call and virtual-browser availability are surfaced separately.

**Queue row selection:** Web sends the selected queue item ID to the owner-only queue playback endpoint. The API verifies the playback revision, room scope and current private-media share. Clients that omit the ID keep the existing Next behavior. Source checks and Web build passed. Signed-in queue playback remains to be verified.

**Web redesign:** Responsive navigation, room and player layouts, media queue, watchlists, chat and account presentation are implemented on existing web routes. The UI change does not establish external playback, media permission, install or screen-reader runtime support. See [design system](DESIGN_SYSTEM.md).

**Room workspace UI (2026-12-21):** Every header uses the icon-only page search; room pages use a single header line with back, room title/member meta, search, app-wide network indicator and profile. Chat messages open a portaled context menu from right-click or the actions button (reactions, reply, owner pin, author edit/delete, copy) while keeping inline edit/delete confirmation and active reaction chips; ordinary message clicks leave text selection and reading alone, and own messages have a separate right-aligned treatment. The portal targets the fullscreen element. Fullscreen/theater expands the player and chat workspace together with a native-video fallback, CSS theater fallback, a persistent fullscreen toggle, F from any room stage outside text fields/dialogs/menus, persistent stage/call controls, and a drag/keyboard-resizable chat separator starting at the default width. Playback title/sync state overlay the player to align with chat; quality/audio/subtitle controls live in an in-player settings panel. Calls use one microphone-on manual Join action, while host-started calls auto-join other members muted. New local or remote camera/screen tracks open Call media; a private screen preview has an explicit **Share with room** action in the stage. Host tiles sort first, focused layouts reset for new media, and per-participant volume control affects only local playback. A People tab lists members with presence and background room refresh. The virtual browser renders in the player stage through a Player/Call media/Virtual browser switch. Local files remain available across client route changes in memory for the current app session. Web typecheck passed; browser, LiveKit, fullscreen, clipboard and shared-browser runtime behavior remain unverified.

Statuses distinguish implemented source from runtime-verified behavior. On 2026-12-20, migrations 0000–0051 were applied to isolated `watch_verify_20261213` on PostgreSQL 17.12 and Drizzle consistency passed; migration 0052 is generated in source but has not been applied. The API build passed and GET /health/ready returned 200 with that database explicitly configured. The pre-existing `watch` database has no Drizzle migration journal and was left untouched. Feature-specific authorization, concurrency, and persistence behavior remain unverified. API/Web checks and isolated-database readiness passed on 2026-12-17. On 2026-12-19 Web typecheck passed; desktop dependencies were restored from the existing lockfile, and its no-emit TypeScript check and Vite production build pass; Tauri packaging/runtime remain unverified. Tauri Rust source slices pass formatting and offline Cargo checks. Browser media behavior, LiveKit connectivity/permissions, email delivery and timing, and desktop runtime remain unverified. No tests were run.

On 2026-12-20, Web typecheck and production build and the independent Desktop TypeScript/Vite build passed after accessibility updates to room-name validation, presence-setting descriptions, and the sign-in status region. No browser/screen-reader interaction or tests were run; desktop async chunks and Tauri packaging/runtime remain open.

| Feature | Web | Desktop | Android | Backend | Verification / restrictions |
| --- | --- | --- | --- | --- | --- |
| Room and mobile follow-through | Safe-area viewport and controls, compact stage labels, keyboard-aware navigation, room chat sizing, stale room response guards and player status below video | Unchanged | Unchanged | Explicit account deletion removes still-owned rooms; automatic guest expiry retains handoff. Per-tab room presence leases require migration 0058 | Web/API builds, Web/desktop/API typechecks and Drizzle consistency passed. Live YouTube, LiveKit, PostgreSQL migration and real-device layouts remain unverified |
| Room and direct-message attachments | Composer accepts up to five 4 MiB files, supports attachment-only messages, streams explicit uploads, shows safe raster previews/download links, preserves ordered attachment metadata/IDs in the account-scoped outbox, inherits the shared 16px touch-input rule, uses a 44px remove target whenever any coarse pointer is available, and limits removal hover to fine pointers | Tauri uses session-backed Rust upload/download/discard commands, focused attachment picker/list modules, attachment-aware room/DM send and reply previews, user-triggered safe raster previews/downloads, and metadata-only IndexedDB outboxes; source implemented, build/runtime pending | In native Android source; device and live API behavior unverified. | Private streamed upload/read routes; owner-only deletion of pending uploads; current room membership and block visibility plus current DM conversation authorization; one-time same-scope pending IDs; ordered idempotency; transaction-locked aggregate quota; 24-hour pending expiry; cleanup reconciliation; retained attached shared history; migration 0051; reply previews disclose attachmentCount only, never filenames | Web/API/Tauri source implemented. API/Web typechecks, Drizzle consistency, Rust formatting/offline Cargo check, and diff checks passed; no tests. Migration 0051 is applied to the isolated verification database. PostgreSQL authorization/concurrency, persistent-volume cleanup, browser accessibility/rendering and real-device touch behavior, Tauri TypeScript/native build, and WebView upload/download behavior remain unverified; Android client remains open (ADR 0072) |
| Home page and health status | Thin server-side route composes a feature-scoped hero, service-health client, private recent-history preview, online-friends preview, and shared shell. Hero links to room creation and invitation joining | Desktop dashboard composes room and Discover actions with up to four rooms, API health, up to four online friends, and three recent-history items; source implemented| In native Android source; device and live API behavior unverified. | Existing no-store status proxy; no change | Web typecheck and production build passed on 2026-12-20; 320px browser review found no horizontal overflow. `/rooms` rendered its unavailable state with API offline; `/join` rendered its missing-token state without an invitation. Desktop TypeScript/Vite production build passed on 2026-12-20; no tests. Desktop responsive layout, screen-reader behavior, account-switch recovery, and Tauri/WebView runtime remain unverified|
| Main navigation | Shared route-aware sidebar across home and app pages; desktop collapse to icon rail; narrow-screen menu drawer with inline-start-aware RTL motion; notification link retains unread count; navigation controls, links, and create action receive 44px targets whenever any coarse pointer is present. Resizing to desktop closes the modal drawer and releases focus trapping; focus retention needs real-window verification | Independent desktop sidebar now includes Home, and the command palette can open it| In native Android source; device and live API behavior unverified. | No API change | Web typecheck and production build passed on 2026-12-20; at 320px the keyboard opened the drawer, Tab reached its links, and Escape closed it. At 860px the drawer opened; a requested 861px viewport reported 862px, switched to desktop, and showed the collapsed 76px rail. The automation left focus on the document body after resize. Real-window focus retention, exact 861px behavior, coarse-pointer sizing, 200% zoom, and RTL rendering remain unverified ; Desktop TypeScript/Vite build passed on 2026-12-20; native runtime remains unverified|
| Private profile photos | Account settings supports explicit choose/preview/save/replace/remove; profile avatars load lazily with initials fallback across profile, friends, requests, blocks, DMs, room members/chat, and voice participants | Account settings supports own photo load/preview/save/replace/remove through bounded authenticated Rust commands; account identity/sidebar, friends, search results, requests, conversation/blocked lists, DM header/messages/search results, room pins, live voice participants, visible room members, room messages/search results show photos with initials fallback; desktop avatar reads are viewport-lazy and refresh after photo changes, block/unblock, and page return | In native Android source; device and live API behavior unverified. | Authenticated bounded PNG upload/removal and photo streaming; bilateral block and tombstone checks; generated owner-scoped files under the private persistent volume; transaction-locked updates, account-deletion cleanup, and active-owner orphan reconciliation; migration 0042 | API/web typechecks and production builds, Drizzle consistency, and diff checks passed on 2026-12-05; Rust formatting, offline locked Cargo check, and syntax-only transpilation of five desktop profile-photo modules plus five touched chat TSX modules passed on 2026-12-13; no tests. Migration 0042 is applied to the isolated verification database. Photos are visible to all signed-in users unless either account blocks the other. Browser/Tauri image decoding, full desktop UI typecheck/runtime, PostgreSQL behavior, filesystem cleanup, and block-change behavior remain unverified (ADR 0056) |
| Room-message replies | Reply to a visible, non-deleted room message; shows a current authorized excerpt in message history and composer; offline outbox retries preserve the reply target | Reply controls on visible messages, composer context/cancel, text-only previews, and account/room-scoped outbox retries that preserve only the target ID; strict send response checks; runtime pending | In native Android source; device and live API behavior unverified. | Migration 0037 stores an optional message reference. Posts require current room membership and a same-room, non-deleted target visible under bidirectional block filtering. History/search/edit/replay responses return current visible previews; tombstones have no excerpt | API/web checks and builds, Drizzle consistency, Rust formatting, syntax-only transpilation of 21 changed desktop TypeScript files across room and DM replies, and diff checks passed; no tests. Migration 0037 is applied to the isolated verification database; PostgreSQL authorization/concurrency, browser interaction, and Tauri typecheck/native build/runtime remain unverified (ADR 0051) |
| Room-message pins | Current room owners pin/unpin up to 50 visible messages; all current members see the pin list filtered by current block visibility | All members can view the pin panel; current owner gets pin/unpin controls for visible messages; list refreshes on room change events, reconnect, and visible polling; strict Rust/shared-contract validation; native runtime pending | In native Android source; device and live API behavior unverified. | Migration 0039 stores a separate same-room message reference. Owner-only mutations lock the room first, require a visible undeleted target, and are idempotent. Deleting a message removes its pin in the same transaction; ownership transfer/account tombstoning preserve shared pins | API/web checks, Drizzle consistency, Rust formatting, TypeScript syntax-only transpilation of seven changed desktop files, and diff checks passed; no tests. Migration 0039 is applied to the isolated verification database; PostgreSQL authorization/concurrency, browser interaction, and Tauri typecheck/native build/runtime remain unverified (ADR 0053) |
| Direct-message replies | Reply controls and composer context in the authorized friend conversation; offline outbox retains the target, and loaded reply previews refresh after target edits/deletion | Reply controls and composer preview/cancel in active friend conversations; account/conversation-scoped outbox retries preserve target IDs; unavailable targets must be cleared before sending; strict Rust response checks; runtime pending | In native Android source; device and live API behavior unverified. | Migration 0038 stores an optional message reference. The API requires current conversation access and an undeleted target in the same conversation; current preview data is derived under that authorization and included in history/search/change/edit/replay responses. Retry identity compares content and target; deleted-peer history remains readable but read-only | API/web checks, Drizzle consistency, Rust formatting, syntax-only transpilation of 21 changed desktop TypeScript files across room and DM replies, and diff checks passed; no tests. Migration 0038 is applied to the isolated verification database; PostgreSQL authorization/concurrency, browser interaction, and Tauri typecheck/native build/runtime remain unverified (ADR 0052) |
| Direct-message send/read status | Shows `Sent` after API persistence and `Read` when the active peer's sequence reaches the outgoing message; refreshes on a content-free peer event and visible polling | Uses the shared page contract and account SSE wake-up; shows `Sent` or `Read` and refreshes the selected thread | In native Android source; device and live API behavior unverified. | Reuses per-user `last_read_sequence`; authorized history pages return the active peer's sequence, or `null` for deleted peers; commit-time `read-position-changed` events carry only the conversation ID | `Sent` means API persistence, not recipient-device delivery. API/web checks and Rust formatting passed; no migration or tests. PostgreSQL/browser/Tauri runtime, concurrent reads, and multi-instance event delivery remain unverified (ADR 0049) |
| Room chat typing indicators | Shared event parser; composer refreshes transient active state every three seconds and displays active members with a six-second local expiry | Native composer sends only boolean state; a separate cancellable Rust-held session reads the member-scoped room SSE stream, validates events against the shared contract, and reconnects with bounded backoff | In native Android source; device and live API behavior unverified. | Authenticated member-only update; respects presence visibility; 60 updates/user/minute/process; SSE omits self and bidirectionally blocked peers; draft text is never sent or stored | API/web typechecks and builds passed. Rust formatting, offline manifest metadata, desktop TypeScript syntax, and diff checks passed for the Tauri adapter; no tests or migration. PostgreSQL authorization, block races, browser/Tauri UI/runtime, accessibility, process-local limits, and multi-instance delivery remain unverified (ADR 0028, 0040) |
| Direct-message typing indicators | Shared strict event parser; composer refreshes transient peer state every three seconds and shows a six-second local expiry | Native composer sends boolean state; the Rust-held authenticated session carries the peer SSE stream through a cancellable bridge with strict event validation | In native Android source; device and live API behavior unverified. | Authenticated conversation participant; friendship and block checks on updates/stream; respects sender presence privacy; only the peer receives events; 60 updates/user/minute/process; draft text is never sent or stored | API/web typechecks/builds and Rust formatting passed; no tests or migration. PostgreSQL authorization, block races, SSE recovery, browser timing/accessibility, Tauri compilation/runtime, and multi-instance delivery remain unverified (ADR 0029) |
| Room-message API read/write boundary | Existing member history/send behavior is unchanged | Not started | In native Android source; device and live API behavior unverified. | `RoomMessageReadService` owns paginated history, search, membership/block filtering, and mention-read state; `RoomMessagesService` owns rate limits, sequence allocation, notifications, replay, and events; mutations use a separate service | Source boundary is implemented. API typecheck/build passed on 2026-12-02; PostgreSQL transaction and authorization behavior remain unverified |
| Room bans | Owners can ban a current non-owner member with confirmation, manage a paginated ban list, retry media disconnection, and unban; normal Remove remains separate | Owner ban action, paginated panel, unban, retry, Rust commands, and shared-contract parsing are in source; native build/runtime unverified | In native Android source; device and live API behavior unverified. | Owner-only `GET /rooms/:roomId/bans`, `POST /rooms/:roomId/bans/:userId`, and `DELETE /rooms/:roomId/bans/:userId`; ban and member-removal cleanup share a room-locked transaction; reusable-link and targeted-invitation joins check the ban again inside their room-locked transactions; LiveKit disconnection runs after commit | Migration 0031 is applied to the isolated verification database. API/web typechecks and builds, Drizzle check, Rust formatting, offline Cargo metadata, desktop TypeScript syntax, and diff checks passed; no tests or runtime verification. PostgreSQL concurrency, LiveKit disconnection, browser behavior, and desktop native build/runtime remain unverified. Stream revocation is process-local (ADR 0042) |
| Player keyboard shortcuts | Focused stage accepts Space/K play/pause and five-second seeking for owners; F fullscreens the room workspace so chat stays beside the player through standard or WebKit APIs, with a native-video fallback when element fullscreen is unavailable and a CSS theater fallback; typing and native form controls are excluded | Focused player stage supports Space/K for owner playback, Left/Right for five-second owner seeks, and F for fullscreen when local media or the official YouTube embed is loaded; interactive controls are excluded and shortcut help is exposed to assistive technology | Android uses touch and system media controls. Keyboard shortcuts are not implemented. | Existing owner authorization remains on playback commands | Web production build passed. No tests; Safari/iPhone fullscreen events and fallback remain device-unverified. Tauri TypeScript syntax transpilation and diff checks passed; desktop typecheck/native build, focus behavior, and accessibility remain unverified |
| Shared Friends TypeScript contract and state boundaries | Shared friend profile/book/request readers in `packages/contracts/friends.ts` | Native transport/response parsing, list polling, relationship actions, and presentation use separate modules and the shared DTO types | Android uses Kotlin wire models and feature-scoped state. | N/A | Web typecheck/build passed; desktop packages are installed, but the desktop TypeScript no-emit check passes; native runtime remains unverified |
| Shared account settings contract | Strict account-settings response reader and Data Saver mode in `packages/contracts/account-settings.ts` | Settings hooks and UI use the same DTO/parser | Android uses Kotlin wire models for account settings. | API reuses the shared settings DTO, Data Saver mode guard, and custom-status rule; browser/Tauri clients keep transport and presentation local | API build, web typecheck/build, and desktop TSX syntax validation passed; desktop native/runtime behavior remains unverified |
| HLS audio-track selection | HLS.js playback can select among advertised audio tracks on this device; native-HLS choices remain browser-managed | HLS.js playback exposes local alternate audio-track selection for supported `.m3u8` sources; native-HLS choices remain WebView-managed | In native Android source; device and live API behavior unverified. | Track choice is local to a player and does not change room playback state | Web typecheck and production build passed; manifest labels, playlist updates, track switching, and native-HLS behavior remain browser-unverified |
| Shared design tokens | Generated CSS variables from `packages/design-tokens/tokens.json` are loaded by the global stylesheet; camera and volume controls use the shared accent | Generated CSS variables are loaded by the app stylesheet; room activity/favorites use the accent and keyboard outlines use the focus token | Generated Kotlin Compose constants (`WatchTokens.kt`) for native Kotlin/Compose UI (ADR 0110) | N/A | `node packages/design-tokens/generate.mjs --check` and a cross-client scan of `var(--watch-*)` references passed after correcting missing accent, text, and error tokens; browser/Tauri/Android visual appearance remains unverified |
| Local player picture-in-picture | User-started browser Picture-in-Picture for media loaded on the local device; local drift correction continues against the latest known playback snapshot while the tab is hidden | Capability-gated user-started Picture-in-Picture for locally loaded media; local drift correction against the latest known playback snapshot continues while the app is hidden when PiP is active | In native Android source; device and live API behavior unverified. | N/A | Web typecheck/build passed; Tauri TypeScript syntax transpilation and diff checks passed. No tests; browser/WebView support, focus behavior, and PiP synchronization remain unverified |
| Client shell | Next.js home and service status | Independent Tauri/React/Vite app with a searchable command palette and system tray in source; desktop build/runtime unverified | In native Android source; device and live API behavior unverified. | N/A | Web production build passed; desktop React/native build and tray runtime unverified |
| Progressive web app | Standalone manifest, 192/512 PNG and SVG icons, production service worker with network-first page navigation and a generic offline fallback | N/A | N/A | N/A | Web typecheck and production build passed; HTTPS installation, offline behavior, and browser cache behavior remain unverified |
| External subtitle tracks | Select local SRT/VTT files for the current device, with SRT conversion, show/hide, text size, and high-contrast settings | Tauri source: local subtitle selection for loaded media, with show/hide, text size, and high-contrast controls inside cinema mode; desktop build/runtime unverified | In native Android source; device and live API behavior unverified. | N/A | Shared converter/settings in `packages/contracts/subtitles.ts`; web typecheck and production build passed, browser text-track/accessibility unverified. Tauri source added; desktop build/WebView behavior and Android remain unverified. Local subtitle selections stay on the device. Owners may separately save a bounded WebVTT sidecar for a private library asset under ADR 0058; shared-track selection is viewer-local (ADR 0021) |
| Command palette and keyboard shortcuts | App-wide icon-only trigger beside the network indicator and profile, or Ctrl/Cmd+K; searchable routes, arrow selection, Enter navigation, and Escape dismissal in source | Source: searchable navigation palette opens with Ctrl/Cmd+K; Arrow keys, Enter, and Escape operate it | Android has a search sheet. Keyboard shortcuts are not implemented. | — | Web typecheck/build passed; browser focus, keyboard, and screen-reader behavior remain unverified. Desktop UI is uncompiled and its keyboard behavior remains unverified |
| System tray | Not started | Source: tray menu shows, hides, and quits; left-click restores the window and window close hides to tray | Not applicable to Android. | — | Rust formatting and offline manifest/lock metadata pass; tray lifecycle and Windows packaging are unverified |
| Accounts and profiles | Register, verify, sign in/out, list active sessions and revoke one or all other sessions, request and complete password reset, read/edit username/display name, and choose a persistent media Data Saver mode used by HLS playback and new camera/screen-share captures, with room-local overrides | Register, sign in/out, read/edit username/display name, edit the shared Data Saver mode, and request a reset email from sign-in; completion is through the web reset page. List active sessions, revoke one or all other sessions, and preserve the current session in source | In native Android source; device and live API behavior unverified. | Auth/session/profile/settings and password reset use one-time hashed challenges; successful reset revokes active sessions. Configured Resend mail is queued asynchronously with AES-256-GCM encrypted challenge tokens and bounded retries; public email responses use a generic message and 250 ms minimum duration. Profile-backed `dataSaverMode` (`auto`, `high`, `balanced`, `data-saver`, `extreme`) is shared across clients | API/web typechecks and production builds passed; account session listing and scoped revocation are implemented across API/web/Tauri source; the web auth proxy isolates session-cookie validation in a focused module. Drizzle consistency through 0014 passed; email delivery, response timing, PostgreSQL/browser behavior and desktop native build/runtime remain unverified |
| Account data export | Signed-in users can download the version 2 JSON export from account settings, including private media file metadata; the UI warns that the file can contain private messages and sensitive source URLs | Account settings invokes an authenticated Rust command with a 12 MiB response cap and 65-second timeout; the shared `readAccountExport` contract validates the complete payload before a user-triggered Blob download | In native Android source; device and live API behavior unverified. | `GET /auth/export` derives account scope from the active session cookie. A read-only repeatable-read transaction feeds focused collectors and the shared strict DTO. Pages are 100 rows; each collection is capped at 1,000 rows, the complete artifact at 10,000 records and 12 MiB. Overflow returns 413 with no partial file. API and web responses use no-store headers; secrets, session IDs, invite bearers, push credentials and other users' message content are excluded | API/web typechecks, API build, Next production build, and diff check passed for the original feature. Tauri Rust formatting, offline locked metadata, five-module syntax-only transpilation, and diff check passed; no tests or migration. PostgreSQL, browser, desktop typecheck/native build, and Tauri WebView download behavior remain unverified (ADR 0043) |
| Account deletion | Password reauthentication and typed confirmation in account settings; clears this browser's unsent message queues and signs the user out. The completion page explains profile anonymization and retained shared history; the delete action receives a 44px target on coarse pointers | Current-password and exact `DELETE` confirmation UI, dedicated Rust command, and account-scoped cleanup for both message outboxes are in source; cleanup fences queue writes in this process | In native Android source; device and live API behavior unverified. | `DELETE /auth/account` requires the active session and current password. Migration 0032 adds a tombstone and 0041 restricts physical deletion through shared-content foreign keys; private database records and sessions are removed while shared DMs, room messages/activity/pins, queues/playback, room watchlists, friendships, and blocks remain. Owned rooms no longer require manual transfer: each owned room with another active member is handed to its longest-standing remaining member (recording an ownership transfer and preserving shared history), while an owned room with no other member is deleted; host-stream state is cleared and revocation/SSE/LiveKit cleanup runs after commit. The Web client hard-navigates to the deleted-account page after deletion and to sign-in or the deleted page after guest clear. Account tombstoning atomically removes uploading and pending unattached message-attachment records, then attempts to remove their staging/stored files while preserving attached files in shared history; orphan reconciliation handles files left by concurrent or crashed writers. Tombstones are hidden from discovery and cannot create new friendships, DMs, messages, or typing state; existing DMs are read-only. API and Web retain the `ROOMS_REQUIRE_TRANSFER` and `ROOM_MEMBERSHIP_CHANGED` conflict contract for compatibility; current deletion only returns `ROOM_MEMBERSHIP_CHANGED` for concurrent membership races | API/Web typechecks, production builds, and diff checks passed on 2026-12-22 after adding automatic owned-room handoff/deletion and post-deletion hard redirects; migrations 0000–0051 are applied only to the isolated verification database. The desktop Rust command formatting and syntax-only TypeScript transpilation passed earlier; no tests. Feature-specific PostgreSQL authorization/concurrency, browser, LiveKit, desktop typecheck/native build and runtime remain unverified. If local IndexedDB cleanup fails, drafts can remain after restart; the server rejects deleted-account sends and deleted accounts cannot sign in. Provider sends already in flight and offline drafts on other devices cannot be recalled remotely (ADR 0044) |
| Rooms, invitations and permissions | Create/list/detail, owner-only name/description editing, friend-targeted and reusable-link invites, join and leave in source | Create/list/detail, owner-only name/description editor, friend-targeted and reusable-link invites, join and leave in source | In native Android source; device and live API behavior unverified. | Member-scoped private rooms and invitations; reusable-link creation/redemption, targeted-invitation creation/inbox listing, and recipient acceptance/decline use separate API services; owner-only metadata updates are enforced by a focused API controller/service; the Next.js proxy keeps transport separate from routing and contract validation | Migrations through 0036 are applied to the isolated verification database; API/web checks passed after separating reusable-link creation and redemption services, and room detail/settings panels remount per room so form state cannot cross rooms (2026-12-22); PostgreSQL permission behavior, browser interaction and Tauri build/runtime are unverified |
| Room member management | Owners can remove another current member from a dedicated member list; owner row is protected | Owners can remove another current member from a focused member panel | In native Android source; device and live API behavior unverified. | `DELETE /rooms/:roomId/members/:memberId` is owner-only, same-origin checked for browser writes, transactional, and returns 204; removal clears matching room presence and room-mention alerts, revokes pending targeted invitations and live event streams, and preserves chat history | API typecheck/build, web typecheck/production build, Rust formatting and offline manifest/lock metadata passed on 2026-12-01; database and UI runtime are unverified. This removes current membership only: it creates no ban, and a still-valid reusable invite link can be used to rejoin (ADR 0011) |
| Room access locking | Room members see lock state; owners can lock/unlock in a dedicated access panel; invitation controls pause while locked; recipients see when pending targeted invitations are paused | Room members see lock state; owners can lock/unlock from a focused panel; reusable invite creation pauses while locked; invitation inbox explains locked pending invites | In native Android source; device and live API behavior unverified. | Owner-only `PATCH /rooms/:id/lock` persists `rooms.locked`; both reusable and targeted invite creation/join paths enforce it under the room lock. Current members keep access; existing invitations remain and work after unlock | Migration 0020 is applied to the isolated verification database. API typecheck/build and Drizzle consistency through 0020, web typecheck/production build, Rust formatting and offline Cargo metadata passed on 2026-12-01; PostgreSQL authorization/join behavior, browser behavior and desktop UI/native build remain unverified (ADR 0012) |
| Configurable room capacity | Owners set a per-room limit from 2–50; all members see current membership against the limit | Owners set a per-room limit from 2–50; room lists and members view show current membership against the limit | In native Android source; device and live API behavior unverified. | Owner-only `PATCH /rooms/:id/capacity`; room row locks serialize capacity changes with reusable and targeted invitation joins; rejects limits below current membership and never evicts members | Migration 0021 is applied to the isolated verification database. API/web typecheck and build, Drizzle consistency, Rust formatting and offline manifest metadata passed on 2026-12-01; PostgreSQL permissions/concurrency, browser and desktop UI/native behavior remain unverified (ADR 0015) |
| Optional room passwords | Owners can set/change/remove a room password; reusable-link join prompts after a protected room is detected | Owners can set/change/remove a password; reusable-link join prompts after a protected room is detected | In native Android source; device and live API behavior unverified. | Owner-only `PATCH /rooms/:id/password`; reusable and targeted invitation joins require a password for new members, while current members retain access. Only `passwordProtected` is exposed; scrypt verifier stays server-side, and failed attempts are limited per account/room per process | Migration 0022 is applied to the isolated verification database. Web no-emit typecheck passed after fixing bodyless targeted invitation acceptance; a no-session probe reached API auth with 401 rather than failing JSON parsing. Signed-in passwordless and password-protected joins and database behavior remain unverified (ADR 0016) |
| Member-visible room activity | Current members can refresh the recent room timeline and load older pages | Current members can refresh the recent room timeline and load older pages | In native Android source; device and live API behavior unverified. | Authenticated `GET /rooms/:id/activity`; current membership is checked on every page, cursors are bound to a room, event writes share transactions with source changes, and retention is capped at 500 events per room. The shared TypeScript contract is in `packages/contracts/room-activity.ts` | Migration 0023 is applied to the isolated verification database; API/web checks and Rust formatting passed, while PostgreSQL, browser, and native build/runtime remain unverified (ADR 0017) |
| Personal room favorites | Members can mark/unmark rooms; favorite rooms appear first | Members can mark/unmark rooms; favorite rooms appear first | In native Android source; device and live API behavior unverified. | Same-origin `PATCH /rooms/:id/favorite`; the caller's favorite state is stored per membership and exposed only in that member's summaries. Web and Tauri share `packages/contracts/room-summary.ts` | Migration 0024 is applied to the isolated verification database; API/web checks and Drizzle consistency passed, Rust formatting and offline metadata passed; database privacy/persistence, browser interaction, and desktop compilation/runtime remain unverified (ADR 0018) |
| Room ownership transfer | Owner selects another current member and confirms the transfer; former owner remains a member and can leave | Owner selects a current member and confirms the handoff; the former owner stays in the room and loses owner-only controls | In native Android source; device and live API behavior unverified. | Owner-only `PATCH /rooms/:id/owner` verifies both owner membership and target membership, atomically demotes/promotes roles and changes `rooms.ownerId`, and preserves room state. The target's 20-room ownership limit is enforced under an account-row lock | No migration is required. API/web checks and Tauri Rust formatting/diff checks passed on 2026-12-01; PostgreSQL concurrency and browser behavior are unverified; desktop UI/native build and runtime remain unverified (ADR 0013) |
| Reusable invitation link management | Owners can list active link metadata and revoke links with a confirmation; raw invite URLs remain visible only when created | Owners can refresh active-link metadata and revoke with confirmation; list/revoke stays available while locked | In native Android source; device and live API behavior unverified. | Owner-only `GET /rooms/:id/invites` returns active metadata only; `DELETE /rooms/:id/invites/:inviteId` revokes under the room lock, including while locked. Token hashes and bearer tokens are never listed | No migration is required. API/web checks passed earlier; Tauri Rust formatting and diff checks passed on 2026-12-01. PostgreSQL concurrency, browser behavior, and desktop UI/native runtime remain unverified (ADR 0014) |
| Room chat | Plain-text send, paginated history with measured row virtualization and stable older-page anchoring, portaled right-click/actions context menu with reactions, reply, owner pins, author edit/delete and copy, active reaction chips, inline edit/delete confirmation, and word/phrase search with paginated newest-first results. Search results refresh after room message events and recovery. Account-scoped IndexedDB retry outbox stays separate | Tauri plain-text send/history, SSE wake-ups, polling, typing, reaction UI, author-only edit/delete controls, room search, and an account/room-scoped IndexedDB message outbox are in source; room-history IPC and strict page-response parsing live in the domain client while the history hook owns cursor orchestration, recovery, pagination and scroll reconciliation; the outbox saves before the composer clears, holds up to 20 items per room and 100 per account, sends a stable client UUID plus expected-account ID for idempotent replay, retries online/visible with exponential backoff for at most eight automatic attempts, and exposes pending status with explicit Retry/Remove actions; mutations use strict shared-contract response validation and loaded-row reconciliation in batches of up to 50 IDs; search uses strict shared-contract 20-result cursor pages and refreshes after room events, reconnects, and visible-only polling, clearing on room/account changes and unavailable state; desktop build/runtime remain unverified | In native Android source; device and live API behavior unverified. | Current room members only; sends use stable client UUIDs and expected-account identity so same-key/same-content retries return the original row while changed content or account mismatches fail; reads and search filter bidirectionally blocked authors; search excludes tombstones and uses PostgreSQL `websearch_to_tsquery('simple')` with a partial GIN index. Only authors may edit/delete under a room-first transaction. Deletes clear content, retain sequence/idempotency, and remove reactions. Mutation events carry no message/author identity. Search is limited to 60 requests per user per API process per minute | Migrations 0026, 0033, and 0034 are applied to the isolated verification database. Web typecheck and production build pass; room history uses the shared measured virtual list with stable prepend anchoring and focused-row retention; Rust formatting, syntax-only transpilation of seven touched desktop TypeScript modules for the room outbox, and diff checks passed. The Tauri outbox remains source-only: desktop typecheck/native build/runtime, browser behavior, and PostgreSQL behavior remain unverified; no tests were run. Mention groups cannot retract alerts per message; event delivery and rate limits are process-local (ADR 0045, ADR 0046, ADR 0060) Stable message-key selectors keep the virtualized history index cache from rebuilding on unrelated renders; Web typecheck and build passed on 2026-12-17, with no browser performance measurement. Unread badges include full-count screen-reader wording in source; actual announcements with live data remain unverified.|
| Room message reactions | Six accessible emoji reactions per message with aggregate counts, selected state, optimistic updates, and SSE refresh plus visible-page recovery | Tauri source: six accessible reaction controls, optimistic toggles, viewport-scoped reads, and visible-page recovery polling; desktop build/runtime unverified | In native Android source; device and live API behavior unverified. | Current-member-only `GET /rooms/:id/message-reactions` batches up to 50 IDs; same-origin `PATCH /rooms/:id/messages/:messageId/reaction`; one reaction per member/message/emoji, six-emoji allowlist, anonymous counts from current members, pairwise block filtering, 60 writes/user/minute per process | Migration 0025 is applied to the isolated verification database. API typecheck/build and Drizzle check through 0025, web typecheck/production build, and diff check passed; no tests. PostgreSQL, browser interaction/accessibility, Tauri native build/runtime, Android client, and cross-instance event delivery remain unverified (ADR 0019) |
| Friends and presence | Friend requests, accept/decline/cancel/remove, exact-username search before sending, online indicators, member-only room presence, and an account privacy toggle to hide online/last-seen in source; signed-in home also previews up to four API-reported online friends; the Friends page composes focused friend-book composer over separate list/action hooks, exact-username search state/form, directory, and request modules | Exact-username lookup through authenticated API plus local filtering of loaded friends; send/cancel/accept/decline requests, remove friends, and show API-provided presence/status subject to account privacy in source; the home preview reuses the same privacy-filtered response and refreshes on tab return; search state/form and directory/request presentation use focused modules | In native Android source; device and live API behavior unverified. | Friend-request transactions and friendship list/removal use focused domain services; GET /friends/search returns at most one verified exact-handle match, hiding self, blocked accounts, friendships, and pending requests; results include only ID, username, and display name; 30 searches/account/minute per API process; mutual friend relationships; 200 friends and 100 inbound/outbound pending requests per account; 30-second visible heartbeat; online for 90 seconds after last heartbeat; hidden accounts return offline with no last-seen to friends and room members | API/web typechecks and web production build passed for exact-username search on 2026-12-02; Rust formatting passed for Tauri source; no tests. PostgreSQL search privacy filtering, browser interaction/accessibility, and desktop UI/native build/runtime are unverified; search and heartbeat rate limits are process-local and need shared coordination for replicas. Home preview account-switch and two-account behavior remain unverified |
| Account blocking | Block friends, requests and direct-message peers; blocked list and unblock controls in source | Block friends and direct-message peers; block actions and the blocked-account list state/view use focused modules | In native Android source; device and live API behavior unverified. | Directional block list; 500 active blocks/account; 40 create attempts/user/hour per process; blocking removes friendship and pending requests, prevents future requests and DMs, and hides pairwise room presence/chat; unblocking does not restore relationships | API typecheck and migration consistency through 0009, web typecheck and Rust formatting passed; PostgreSQL/browser/native runtime unverified |
| In-app toast feedback | Shared responsive toast viewport with screen-reader status roles and dismiss controls; success feedback in friend and block flows | Not started | In native Android source; device and live API behavior unverified. | — | Web typecheck/production build passed; layout, timeout, dismissal and screen-reader behavior remain unverified; no tests run |
| Custom statuses | Edit/clear an 80-codepoint status and display it to friends/current room members while presence sharing is enabled | Edit/clear in account settings; display for friends in picker and conversation list while sharing is enabled | In native Android source; device and live API behavior unverified. | `/auth/settings` stores `customStatus`; friend and room-presence results include `statusText` only when visible | API typecheck and migration consistency through 0010, web typecheck/build and Rust formatting passed; PostgreSQL/browser/native runtime unverified |
| Direct messages | Friend-linked inbox, conversation open/create, paginated history with measured row virtualization and focus-safe windowing, plain-text send, live wake-ups and unread counts, bounded retry outbox, per-conversation word/phrase search, context-menu and ellipsis actions for reply and author-only edit/delete, inline delete confirmation, edited markers and stable tombstones. DM reactions have Web/API source; DM pins remain open. Room chat supports reactions and owner pins | Friend-linked inbox/sidebar and thread use shared DTOs, per-conversation unread badges, and focused workspace/history/send/outbox/search modules; native author-only edit/delete controls use strict commands/response validation and reconcile loaded history in bounded batches on account wake-ups and visible polling; DM response validators live in a dedicated Rust module shared by conversation/message and search commands; desktop search uses shared-contract 20-result pages with strict Tauri response validation and wake-up/visible-poll refresh; native build/runtime remain unverified | In native Android source; device and live API behavior unverified. | Durable canonical friend conversations with sequenced plain-text messages; mutual friendship and absence of a block checked on every read and write; optional `(conversation_id,sender_id,client_message_id)` idempotency key and expected-account check; same-key/same-content retries return the original message without another sequence or notification; per-user read positions are independent of notification preferences; author-only edit/delete requires both accounts active, clears content into idempotent tombstones while preserving sequence and retry identity, and excludes deleted rows from search/unread counts; authorized changed-message reads are bounded to 50 IDs; content-free SSE wake-ups reconcile web loaded messages and signal a bounded-history resync on bootstrap overflow; search uses `websearch_to_tsquery('simple')`, a GIN index, 120-code-point queries, 30-result pages, and conversation/query-bound cursors without changing read positions; search and mutations are limited to 60 searches and 30 total mutations per account per API process per minute; process-local live delivery and polling recovery | Migrations 0027, 0029, 0035, and 0036 are applied to the isolated verification database. Web typecheck and production build pass; direct-message history uses the shared measured virtual list with stable prepend anchoring and focused-row retention; Rust formatting, desktop TypeScript syntax transpilation, and diff checks passed. Full desktop typecheck is unavailable without desktop dependencies; no tests or browser/database runtime checks. PostgreSQL authorization/index behavior, unread positions, event delivery, browser behavior, and multi-instance delivery remain unverified; deleted-peer conversations are read-only; Android search remains open; desktop search is in source but Tauri build/runtime remains unverified (ADR 0023, ADR 0031, ADR 0039, ADR 0047, ADR 0048, ADR 0060) Stable message-key selectors keep the virtualized history index cache from rebuilding on unrelated renders; Web typecheck and build passed on 2026-12-17, with no browser performance measurement. Unread badges include full-count screen-reader wording in source; actual announcements with live data remain unverified.|
| Synchronized playback and queue | Controls, queue, explicit local media consent, workspace fullscreen that keeps chat beside the player through standard or WebKit APIs with native-video and CSS theater fallbacks, the shared 16px touch-input rule, 44px queue action targets whenever any coarse pointer is available, and fine-pointer-only queue hover styles, direct HLS `.m3u8` playback with HLS.js account-default/automatic/manual quality and per-stream Data Saver targets; native HLS quality stays browser-managed; room sync and device sync are separate hooks; browser EventSource lifecycle, event decoding and visibility handling use a focused hook, while the controller retains DTO validation and recovery polling | Owner controls, queue add/remove/next, member local loading/volume, fullscreen cinema mode for locally loaded or officially embedded YouTube media, visible-only snapshot polling and queue refresh in source; explicitly selected `.m3u8` URLs load through HLS.js with local rendition/audio-track controls and direct/local media paths remain separate; Rust playback and queue commands/response validators are separate; controller, device hook and player/queue views are separate | In native Android source; device and live API behavior unverified. | Owner-only revisioned playback, ordered queue and authenticated playback SSE; API DTO/validation helpers are separate from transactional service behavior; queue CRUD has a dedicated controller/service and shared access/data helpers; playback SSE HTTP lifecycle has a dedicated controller; browser event transport has a focused hook; the account Data Saver mode is stored in profiles | API typecheck/build and Drizzle consistency passed; Web production build passed; Safari/iPhone fullscreen, coarse-pointer input zoom/touch behavior, HLS CORS/browser interaction, PostgreSQL/SSE/native runtime remain unverified; desktop Rust formatting passed after the playback/queue module split, but desktop UI/native, HLS/WebView, and fullscreen behavior were not compiled or run; HLS manifests and segments still depend on source CORS; no provider or DRM bypass; the seek slider now supplies formatted accessible position/duration text, with loaded-media announcement unverified |
| Official YouTube room playback | Recognizes supported HTTPS YouTube URL forms; explicitly loads YouTube's privacy-enhanced IFrame Player after an authenticated eligibility check; synchronizes room play/pause/seek, provider-supported speed and repeat; native YouTube controls retain captions, quality and branding; records private progress only after explicit local load and a positive player duration, using the canonical video URL | Shares the player lifecycle/sync package; uses a dedicated Rust command with the in-memory authenticated client; provides explicit load, room timeline, owner controls, validated external links, and private history progress. Source implemented; desktop React/native runtime unverified | In native Android source; device and live API behavior unverified. | Eligibility endpoint requires a signed-in room member and an exact match with the active room source. The server-only YouTube Data API key checks `status.madeForKids` and `status.embeddable`; unknown results fail closed and are not persisted. Per-account hourly and per-process daily limits are process-local; origin is checked. No stream extraction or DRM bypass (ADR 0073) | Web typecheck and production build passed 2026-12-19; five changed Desktop TypeScript modules passed syntax-only transpilation. Rust formatting/offline Cargo check, JSON parsing and diff checks passed previously. `YOUTUBE_DATA_API_KEY` is unset, so provider eligibility and browser/WebView behavior remain runtime-unverified. Watch History source exists; persistence/runtime behavior is unverified. Desktop dependencies are installed, but its TypeScript no-emit check passes, but Vite lacks `@rolldown/binding-win32-x64-msvc`. No tests; cross-instance quota enforcement remains open |
| Shared room watchlist | Separate web state/loading, add-form, and item-action modules compose member add/read, creator or owner removal, owner queue action for playable media only; TMDB catalog rows are labeled non-playable and have an explicit open-catalog action | Member add/read, creator or owner removal, owner add-to-queue in source | In native Android source; device and live API behavior unverified. | Member-scoped reads/adds, creator/owner removal, 100 items per room and 30 additions per user per hour per process; playback API rejects TMDB catalog domains | API typecheck and migration consistency through 0012, web typecheck/build after the room watchlist UI split, and desktop Rust formatting passed; PostgreSQL/browser/native runtime unverified; URLs are never fetched and media requires local user action |
| Personal watchlist | Add, open by explicit action, and remove private media links; TMDB catalog rows are labeled metadata-only and open as catalog pages | List, add, remove, locally search by title or hostname without inspecting URL paths or queries, copy source URL, and explicitly open validated HTTP(S) links in the system browser in source | In native Android source; device and live API behavior unverified. | Account-owned newest-first entries; 250 items/account and 30 additions/user/hour per process | API typecheck and migration consistency through 0012, web typecheck/build, Rust formatting and desktop TypeScript syntax validation passed; PostgreSQL/browser/native runtime unverified; URLs are never fetched automatically |
| Optional TMDB discovery | Authenticated movie/TV search, daily/weekly trending, details with descriptions, images, genres, dates, ratings, cast and official YouTube trailers; save/open catalog links in personal/shared watchlists | Authenticated trending/search, details/cast, paginated results, and metadata-only personal/shared watchlist actions in source; catalog/trailer links open through Rust in the system browser | In native Android source; device and live API behavior unverified. | Optional authenticated API routes use a server-side read token, bounded fixed-endpoint requests, adult filtering, timeouts and process-local per-user/global rate limits; image configuration is cached in memory for six hours; metadata is not persisted | API/Web typechecks and production build, Desktop TypeScript/Vite production build, and offline locked Rust build passed; no TMDB token configured, so live provider, Web/Tauri runtime and logo behavior remain unverified. TMDB developer API use is noncommercial; commercial use needs a license (ADR 0008) |
| Local-file synchronized playback and host stream | Owners choose a video and share its sampled fingerprint; each device explicitly chooses a matching copy. Web and Tauri owners can explicitly publish the matched video element in a dedicated session-specific LiveKit room; guests choose that stream or a matching local copy | Matching, synchronized media playback, subtitles, local volume, shared timeline, and Web/Tauri host-stream controls are implemented in source; Android not started | Local matching, synchronized playback, host-stream subscription and video-only publishing in source. Device verification remains open. | Existing room owner authorizes the source; API enforces owner-only 60-second publisher grants and current-member subscriber grants bound to source fingerprint and UUID session generation. The API snapshot carries nullable `streamSessionId`; no bytes, file name, path, MIME type, or object URL are sent. Queue entries remain HTTPS URLs and local sources are excluded from URL-based history | Migrations 0028 and 0050 are applied to the isolated verification database. API/Web typechecks and builds, Drizzle consistency, Rust formatting/offline locked check, and diff check passed for the Web slice. Tauri Rust transport compiles offline and seven changed TypeScript modules passed syntax-only transpilation; full desktop build, tests, and browser/LiveKit/database runtime checks were not run. A not-yet-joined stateless token may be usable in its isolated old room until 60-second expiry. Sampled fingerprints are not proof of whole-file identity; no conversion, implicit upload, or OS display capture (ADR 0025, ADR 0067) |
| Watch history | Private history page lists progress, opens an item by explicit action, and supports per-item removal or clearing all; local video records through its metadata-gated recorder. YouTube initial and periodic checkpoints wait for the player to match the current room revision and report usable metadata; pause/end uses fresh IFrame time reads. Progress samples every 60 seconds while playing. Final source-exit checkpoints are best effort when the 15-second forced-save floor or an in-flight request applies. YouTube history stores a canonical video URL without room-link tracking parameters. Private-library entries reopen through the exact same-origin player route and can resume from bounded saved progress. The signed-in home page previews up to three latest items with explicit resume/open actions | Web/API and Tauri source: history UI and local-player progress recording, including YouTube IFrame progress through the official player API; Web also reopens owner-only private library videos from history. Resume does not autoplay | In native Android source; device and live API behavior unverified. | Authenticated per-account history keyed by canonical URL hash; position/duration and last-watched time update on repeat; at most 500 newest items; list/delete operations are user-scoped; 360 record writes per account per hour per API process. Shared DTO/response validation lives in `packages/contracts/watch-history.ts`; Web/Tauri writes pin `expectedAccountId`, which the API checks against the active account; Rust validates the native wire shape | Web typecheck and production build passed 2026-12-19; five changed Desktop TypeScript modules passed syntax-only transpilation, and the prior Rust formatting/offline check still applies because Rust did not change in this slice. No tests ran. PostgreSQL persistence, browser/provider behavior, and desktop UI/native build/runtime remain unverified; the desktop TypeScript no-emit check and Vite production build pass; native runtime remains unverified. Non-YouTube source URLs remain private and may contain sensitive query values; API never fetches or relays them (ADR 0007, ADR 0059) |
| Voice, video and screen sharing | Room audio single Join/Start call with microphone on, named in-call controls, side-panel Call tab with participants/settings/previews (auto-opens for camera/screen), Call media stage with host-first camera/screen tiles, multi-view or focused layouts, per-participant mute and tile fullscreen, host-present auto-join and host-leave auto-leave (3-second member-checked call-state polling), recoverable microphone/camera retry prompts after refused permission, stable playback across call join/leave, user-initiated microphone access, mute and optional push-to-talk, remote audio, reconnect states, autoplay recovery, microphone/speaker selection where supported, per-participant remote-audio volume sliders, an opt-in camera toggle with local/remote video tiles, Automatic/Data saver/Standard/High camera profiles, opt-in room-session camera shutoff after a sustained very-poor estimate, Automatic/Extreme Data Saver/Data Saver/Standard/High screen-share capture profiles with matching encoder caps, plus explicit camera-device selection with permission-free enumeration and no silent fallback if the selected camera disappears; preview-first screen sharing with private local preview, explicit video publish, and optional screen/tab audio are in source; camera operations share a serialized queue, while local capture/publish lifecycle and remote screen-track subscriptions use focused hooks | Audio-only voice plus source for explicit camera capture, permission-free camera inventory and selection before capture, Automatic/Data saver/Standard/High camera capture profiles from the shared account mode and optional network estimate, an off-by-default room-session camera shutoff when a supported very-poor estimate persists for 15 seconds (never restarts the camera; download estimates are only a rough upload proxy), Automatic/Extreme Data Saver/Data Saver/Standard/High screen-share targets and encoder caps frozen for preview/publish, private screen selection preview and confirmation, opt-in screen audio, local actual width/height/frame-rate readouts when reported, remote camera/screen video, active sharing indicator, and track cleanup | In native Android source; device and live API behavior unverified. | Member-authorized token endpoint derives room/identity from the account and issues each current member five-minute grants allowing publication from microphone, camera, screen-share video, and screen-share audio sources, with capture available only through user-initiated client flows; API leave/removal calls LiveKit participant revocation before membership changes; member-checked `GET /rooms/:id/call-state` reads LiveKit room participants to report host presence and returns unavailable when LiveKit config is absent; per-user poll rate limit is process-local | Strict targeted TypeScript check for the shared auto-disable contract and affected Desktop module graph passed using cached Web React/LiveKit types; full Web typecheck and diff check passed. No tests or dependencies. The desktop TypeScript no-emit check and Vite production build pass after the locked Windows binding was restored; Windows runtime verification remains open. Windows WebView2 camera/display picker, permission-free enumeration/labels, camera/screen profile output, auto-disable timing/recovery/no-auto-restart, actual-setting readouts, audio, remote tiles, and cleanup need Windows runtime verification; LiveKit credentials are absent (ADR 0024, 0032–0035, 0038, 0068–0071; issues LK-001–LK-003) |
| Voice activity indicators | LiveKit active-speaker events show a text Speaking cue for local and remote participants; state stays in memory and resets with the connection lifecycle | LiveKit active-speaker events label local and remote participants “Speaking” while connected; state stays client-local | In native Android source; device and live API behavior unverified. | No API or storage; activity is client-local | Web typecheck, diff check, and production build passed; Desktop TypeScript and Vite production build passed on 2026-12-20. No tests. LiveKit behavior in browser/WebView and native Tauri runtime remain unverified |
| Private media library | Web supports resumable 4 MiB chunk uploads, server-verified per-part/full-file SHA-256, cancel, list, owner-only MP4/WebM browser playback, filename filtering, download and delete; owners can save private WebVTT sidecars and current room members can select them. A focused hook owns completion polling and its abort lifecycle | Tauri source lists account-owned assets and sessions, shows reserved storage and per-part progress, filters assets locally by filename, and supports asset deletion/cancellation plus native file-drop upload/resume. Rust hashes bounded parts during preparation, revalidates saved/local parts, and sends one bounded chunk at a time. An explicit native download streams the original through the authenticated Rust session, checks account identity, size and SHA-256, reports byte progress, and saves collision-safe filenames to Downloads; authenticated native library playback is not implemented | In native Android source; device and live API behavior unverified. | Owner-scoped upload sessions, 2 GiB/file and 10 GiB/account reservations, 1,000 assets/account, 2 active uploads, private local-filesystem storage, range downloads, expiry/tombstone reconciliation, persisted async completion state with a dedicated API worker service, subtitle sidecars, and a configured aggregate logical quota over media, uploads, and profile photos; migrations 0040–0046. Metadata job and metadata tables are in migration 0047 | API typecheck and compile passed on 2026-12-16 after adding the production `MEDIA_STORAGE_LIMIT_BYTES` gate and a shared transaction lock for reservations, profile-photo saves, subtitle additions, and upload completion transfers; Web checks/builds passed for the client split. Media upload and subtitle/profile-photo writes return 503 in production until a valid cap is configured. Migrations 0045–0046 are applied to the isolated verification database; no tests. PostgreSQL quota races, profile-photo replacement accounting, volume headroom, filesystem permissions, download/playback ranges, browser codec/seek behavior, deletion recovery, and Tauri runtime need verification. The cap measures logical bytes only; reserve assembly/staging/orphan headroom separately and monitor free disk. Web and Tauri derive the same account/file/content UUIDv8 from a versioned domain, exact filename/size and ordered part hashes; both resume exact-ID sessions, and the API validates UUIDv8 identity before assembly. Current clients send expectedAccountId; desktop additionally checks the authenticated account against the prepared account. Pre-fingerprint sessions with a different ID must be canceled or expire before re-upload. Lost-response recovery and cross-client resume need browser/native/API runtime verification. One API process with persistent volume only; default Vercel serverless storage is unsuitable. Upload and playback still use original files. A separate FFprobe/FFmpeg pipeline generates private HLS renditions and optional thumbnails; migrations 0047–0049 are applied; runtime verification remains pending. Room sharing is tracked in the adjacent row (ADR 0005, ADR 0054, ADR 0057, ADR 0061) |
| Room sharing for private uploads | Room owner selects an MP4/WebM from their private library and adds it to the shared queue; current room members stream it through authenticated same-origin playback | Desktop owners can add their own MP4/WebM library videos to the room queue and play shared videos through a native capability; live verification remains open | In native Android source; device and live API behavior unverified. | Owner-only queue share references the room, queue item and asset; active room membership and asset-owner account state are checked on every byte-range request; queue removal or asset/account deletion revokes access while preserving queue history | Migration 0043 is applied to the isolated verification database. API/Web typechecks and production builds, Drizzle consistency and diff checks passed; no tests. PostgreSQL authorization/concurrency, browser range/codec behavior, deletion/revocation runtime remain unverified (ADR 0057) |
| Saved subtitles for shared uploads | Owners can manage private WebVTT sidecars on eligible MP4/WebM assets; room members can select a saved track without synchronizing that choice | Not supported; desktop parser counts subtitle bytes toward its storage meter | In native Android source; device and live API behavior unverified. | Asset-owned text tracks, maximum 512 KiB per track and eight per asset, one per language; sidecar bytes share the 10 GiB account quota; room access rechecks membership, live queue share, and active asset owner | Migration 0044 is applied to the isolated verification database. API/Web typechecks and production builds, API build, Drizzle consistency passed after migrations 0000–0051 were applied on 2026-12-20; no tests. PostgreSQL behavior, browser text-track rendering, Tauri and Android support remain unverified (ADR 0058) |
| Media processing, private HLS, and thumbnails | Web provides owner-scoped job status/retry/cancel and adaptive private-library playback with native/original fallback, account Data Saver/network-aware quality policy, local rendition selection, an approximate active HLS.js level data-use estimate, and lazy owner-only thumbnails with accessible fallback; existing room player consumes authorized HLS queue sources. Native HLS does not expose a data-use estimate | Not started | In native Android source; device and live API behavior unverified. | NestJS authorizes owner and current room member for each master, variant playlist, and segment request and owner for thumbnail reads; separate upload/original-file and rendition/thumbnail storage providers share validated private path helpers; BullMQ coordinator reserves quota and finalizes renditions/posters; network-disabled processor receives one read-only attempt-scoped source | Migrations 0047–0049 are applied to the isolated verification database. H.264/AAC fragmented-MP4 HLS renditions and optional ≤640px/1MiB JPEG thumbnails, combined quota accounting, attempt ACK fencing, private storage, room queue URL selection, and same-origin Web proxies are in source. API typecheck/build, worker/processor/Web typechecks, Drizzle consistency, Compose config, processor syntax, and diff checks passed. No tests, image builds, or feature runtime verification. Keep processing disabled until Docker/PostgreSQL/Redis/storage and browser playback checks pass; approximate FFmpeg timestamp progress is implemented in source; runtime accuracy and recovery remain unverified (ADR 0062–0066) |
| Shared browser | Web session panel and Neko adapter implemented with video readiness, retry and input gating; headless Chromium video playback and an audio track verified on staging; audible output remains unverified; controller revocation and member removal passed on the VPS | Desktop bridge open | Neko viewer and room-scoped controller access in Android source. WebRTC, audio and permissions remain unverified. | API, gateway and supervisor source implemented; pinned runsc worker and proxy/TURN topology staged | Isolated Chromium/Neko TURN video and audio, basic proxy checks and worker cleanup passed. Public Web/API signaling was checked separately. Extension filtering, audible output and comprehensive isolation remain unverified. Staging access is enabled for authenticated room members. |
| Data saver and reconnection | Account media Data Saver default applies to HLS playback and new camera/screen-share captures; local camera/share choices override it; per-stream HLS.js quality modes apply conservative browser-estimate caps; chat SSE with 60-second delta recovery; playback SSE and local drift checks pause while hidden and reconcile on return | Shared account Data Saver preference is used for HLS quality default; desktop offers local automatic/bounded modes, fixed renditions and alternate audio tracks; its adaptive/bounded HLS.js modes apply the shared approximate WebView estimate cap when supported, while High/fixed choices override it | Android room and library players apply account quality limits and approximate default-network link bandwidth caps, with manual overrides; SSE reconnects with jittered backoff and refreshes direct-message lists; device behavior unverified. | Message history is the recovery source; account mode is stored in profiles; room event hub is process-local | Web typecheck/build passed; network behavior, multi-instance delivery, browser quality switching and low-end device performance remain unverified |
| Browser connection estimate | App-wide top-bar Wi-Fi-style indicator reports browser `effectiveType`, estimated downlink/RTT, browser Data Saver preference, online state, or unsupported status; hover/click details label all estimates as approximate hints | Room voice panel displays the WebView's online/unsupported state, optional effective type, downlink, RTT, and Data Saver preference; it labels values as approximate hints that do not measure room media throughput | Browser-specific feature. Android uses Media3 adaptive selection and quality caps. | No server collection or network probes | Web typecheck and production build passed on 2026-12-21; Desktop checks/builds passed earlier; no tests. Browser/WebView Network Information API support, estimate usefulness and actual media throughput remain unverified (ADR 0030) |
| Network-aware HLS quality | HLS.js adaptive/bounded effective modes (`auto`, `balanced`, `data-saver`, `extreme`) can cap at 240p for very slow estimates and 480p for limited/Data Saver estimates; account High, explicit High, and fixed renditions stay uncapped; room and library playback show approximate active-rendition MB/min | Tauri reuses the 240p/480p policy for adaptive/bounded HLS.js modes when WebView estimates are available; High/fixed choices override it; HLS.js playback shows approximate active-rendition MB/min and native HLS stays WebView-managed without an estimate | In native Android source; device and live API behavior unverified. | Browser/WebView-only estimate; no server measurement | Web typecheck/build passed; Tauri estimate is in source and desktop TypeScript and Vite production builds pass; runtime remains unverified. Browser and Tauri WebView cap behavior, playlist switching, data-use estimate accuracy, and rendition fallback remain unverified; estimates are approximate, not bandwidth guarantees. Audio-only fallback for mixed manifests remains open because HLS.js filters those variants; safe child-playlist switching needs VOD/live continuity verification (ADR 0030, ADR 0036, ADR 0066) |
| Notifications and settings | Persistent grouped feed for incoming friend requests, direct messages, room mentions, and targeted room invitations; mark one/all read, per-type preferences, unread nav badge, visible-only 30-second polling, explicit generic Web Push opt-in with account-scoped status, and persistent screen-reader live regions for feedback | Tauri notification feed/preferences, room-mention and room-invitation groups, pending invite inbox, and nav unread badge in source; full build pending | In native Android source; device and live API behavior unverified. | Authenticated, owner-scoped notification routes; friend-request, DM, room-mention, and room-invitation notifications are created in their source transactions. DMs group per conversation; mentions group per room, notify only current unblocked members, and store no message text. All four preference types default enabled. Optional Web Push uses VAPID and a transactional generic outbox with endpoint ownership checked for the current account. Alerts clear when requests are resolved, DMs are opened, mentions are read on room-chat access or cleared on leave, room invites are accepted/declined/expired or revoked on block, or the friendship is removed/blocked. | API/Web typechecks and production builds passed; Drizzle consistency passed and migrations 0000–0051 are applied to the isolated verification database. Notification-specific PostgreSQL behavior, VAPID configuration, browser permission flow, provider delivery, and desktop runtime remain unverified. Web Push requires configured VAPID keys. Native OS alerts, Android notifications, and media-processing events are not implemented |
| PostgreSQL readiness | Displayed through same-origin status route | Native liveness/readiness view in source | Server-side health check; Android exposes connection diagnostics. | Readiness returns 503 when DB is missing/unreachable | Status paths implemented; database runtime unverified |
| API liveness | Not applicable | Native client checks it in source | Android exposes connection diagnostics. | `GET /health/live` | Earlier API tests and loopback request passed; this only indicates process liveness |
| Web service status | Liveness and DB readiness view | Not applicable | Not applicable | Health endpoints | Web typecheck/build passed; browser behavior unverified |

**Interface cleanup:** Web and Desktop copy, hierarchy and interaction states were refined. Web room and library loading use shared skeletons, and the command palette respects open dialogs. TypeScript checks passed for Web, API and Desktop. Runtime visual review remains unverified.

## Web interface refinements

| Feature | Status |
| --- | --- |
| Queue links, YouTube search cards and catalog search | Source implemented, provider and browser interaction unverified |
| Room mentions and People fallback | Source implemented, live presence and guest interaction unverified |
| Themed selects, player fullscreen and local file title | Source implemented, browser interaction unverified |
| Web room conversation refinements | People lists members with Here and Away status. Typed @ suggestions include guests. Chat fills the side panel height. Fullscreen has separate chat and exit controls. A local guest appeared in People and typed suggestions after the API origin fix. Multi-member and fullscreen behavior remain unverified. |
| Web confirmation dialogs | Destructive web actions use a themed, keyboard-dismissable confirmation dialog. Runtime interaction remains unverified. |
| Web color and scheduling inputs | Room title colors and drawing ink use themed swatches and hex entry. Screening forms use a themed calendar and local time entry. Web typecheck passed; browser interaction remains unverified. |
| Web YouTube player and queue | Player supports discovery, search, video links, playlist browsing, multi-select queue imports, and link imports. Search and playlist selections include thumbnail cards. A populated discovery feed was observed in the local guest browser. Playback and imports remain unverified. |

**Player-stage directories:** Web and desktop source includes in-stage Archive/IPTV browsing and immediate curated Archive selections. Live provider and playback behavior remain unverified. Web supports queue selection from the directory.

**Room catalog stage:** Web, desktop and Android include in-stage Archive/IPTV browsing and curated initial results. Web and desktop provide a sandboxed shared-link frame with an external fallback. Provider restrictions, actual playback and device behavior remain unverified.

**YouTube recovery:** Web offers an opt-in device-only embed after an eligible video’s player API fails, with a direct provider link. Synchronization is unavailable in this mode. The preview frame remained blank in the in-app browser.

**Web file and attribution follow-up:** Web local-file title defaults survive reopening the picker, and the TMDB attribution and logo are in Terms. Web production build passed.

**Themed local video controls:** Web private library and streaming-guide videos use themed transport controls. The controls have not been verified in a browser.

**Web local-file matching:** The picker displays the shared room title and returns to the player after a matching file is selected. The title defaults to the filename and can be customized. Production build and preview matching flow verified.

**Web channel category selector:** IPTV browsing uses the shared themed selector. Web production build passed. Interactive selection remains unverified.

**Web YouTube search:** Player, queue and link search support a curated fallback when global search is unavailable. Live player and queue results were observed in the preview. The fallback remains browser-unverified.

**Web playback preview:** In-player selection reached the YouTube playback surface. The provider API failed to load in the preview, so synchronized YouTube playback remains unverified.

**Local file names:** Web displays the shared filename independently of the room title. Direct and queued metadata were verified with two local guest members. Migration 0083 is required. Desktop TypeScript and offline Rust checks passed; native playback remains unverified. Older clients with strict source validation need the updated client before receiving filename-bearing sources.

Web player browsing and themed selectors: production build passed. Channel browser width and category menu layout verified in the local preview.

Web YouTube discovery supports a shuffled curated feed and manual reshuffling. Both were checked in the local preview. Global search and playback eligibility require a configured YouTube Data API key.

Web YouTube search and thumbnails were verified with the configured local API key. The thumbnail endpoint limits response size and time. The preview browser could not load the official player script, leaving synchronized playback unverified.

Web YouTube playback shows the selected poster and a retry action. Automatic startup and the provider-error state were verified in the preview. Synchronized playback remains unverified because the preview browser could not load the YouTube player script.

Web queue YouTube search and playlist cards load thumbnails immediately. Production build passed and live search card layout was visually verified.

Web HLS quality and audio selectors use themed menus. Production build passed; multi-track playback requires a suitable stream for runtime verification.

Web video source entry supports search and direct links in one field. The production build passed. Search failures and limits are surfaced with curated fallback.

Web YouTube search supports five requests per account per rolling hour and retains the global daily cap. Live search and source selection were verified after the local API restart. Redis behavior remains unverified.

Room presence and typed guest mentions were checked in the local preview for the current member. Multi-device synchronized YouTube playback remains unverified in the preview browser.

Web form controls use themed selectors and scheduling inputs. Production build passed. Room dropdown selection was verified in the local preview. Calendar interaction remains unverified.

The empty room player accepts a link or YouTube search terms and routes searches to the in-player results. Production build passed. The transition remains unverified interactively.

Web refreshes the People and mention roster when presence detects membership changes. Production build passed. Multi-user timing remains unverified.

Web queue entries show YouTube thumbnails and readable source labels. The production build passed and a saved thumbnail rendered in the local preview.

Web room chat uses the available viewport height on narrow layouts. Production build passed. Narrow-screen rendering remains unverified.

The configured YouTube API returned an eligible preview video. The in-app browser could not load the official player API, so synchronized embedded playback remains unverified.

The Web YouTube player opens with a shuffled live popular feed when available and curated videos as fallback. The production preview displayed six loaded thumbnails.

The local production preview confirmed fullscreen chat toggling, return to the normal layout, and typed @ suggestions for the guest owner. Multi-client timing remains unverified.

Web YouTube search and popular results now filter for explicit embeddable, non-kids status. API compilation and a live room search passed. Embedded playback remains unverified in the in-app browser.

The room list favorite control and room icon use matching 48-pixel boxes. The production preview confirmed their dimensions.

Two local guest sessions confirmed mutual room presence and removal from live presence after leaving. The temporary owner account remains subject to automatic expiry.

**Web playback speed selector:** Shared themed selector integrated with available playback rates. TypeScript and production build passed. The local room preview showed the file name and accepted a 1.25× speed selection.

**Pasted YouTube links:** Web and API use a YouTube video ID for untitled links. Web production build and API compilation passed. The fallback does not fetch the video title.

**Mobile YouTube recovery:** The notice expands to show its actions on narrow screens. The production build passed and the 390-pixel preview showed the recovery controls.


## Free feature ports, 2026-12-28

| Capability | Web/API source | Runtime verification |
| --- | --- | --- |
| Direct peer file ranges | Implemented | Pending |
| Local transcoding and HLS publishing | Implemented | Pending |
| Torrent playback | Implemented | Pending |
| Cloud browser fleet | DigitalOcean, Hetzner and Scaleway allocation, enrollment, pinned gateway transport and operator-approved profile selection | Live provider and media verification pending |
| Shared-browser duration | API, Web and desktop start panels support configured limits | Runtime verification pending |
| Shared-browser display presets | API, Web and desktop expose supervisor-approved presets through 1080p | Runtime verification pending |
| Large rooms | Owner-configurable capacity up to 150 across API and clients | Live load and media throughput unverified |
| Shared HLS relay storage | Optional Redis store across API instances | Live Redis and media verification pending |
| Private remote renditions and downloads | Implemented | Pending |
| Shared watchlist titles, room extension and invite management | Implemented | Pending |

All product capabilities remain free. See [free feature porting](FREE_FEATURE_PORTING.md).

## Desktop free media ports

| Capability | Desktop source | Runtime verification |
| --- | --- | --- |
| Direct peer file ranges | Host and viewer through native range bridge | Pending |
| Room HLS relay playback | Authenticated native playlist and segment bridge | Pending |
| Room HLS relay publishing | Desktop local-file publishing through authenticated native transport and WebCodecs | Pending |

Desktop TypeScript and offline locked Cargo checks passed.
