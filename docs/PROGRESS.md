# Progress

**Web loop and end-of-video synchronization**

Native Web and shared YouTube playback compare drift across the shorter path at a loop boundary and avoid restarting finished media while the room advances or pauses. YouTube loop transitions also avoid false seek commands. Paused YouTube seeks use the actual timeline and a tighter tolerance. Reconnection retries include bounded jitter. Focused and integrated Web TypeScript checks passed. Browser and multi-user behavior remain unverified.

**Admin workspace redesign**

Web administration now uses a dedicated responsive workspace with grouped navigation, linked platform metrics, service monitoring and a request-volume chart. Existing management pages and actions remain available within the workspace. Final Web TypeScript reported an unrelated YouTube playback argument mismatch. Browser behavior remains unverified.

**Web room playback interruption recovery**

After a room has loaded, a transient playback or queue refresh failure keeps the player mounted with the last known room state. A visible notice offers sync retry, and a successful refresh clears the notice. Visible rooms retry with backoff from five to thirty seconds during interruptions and resume normal periodic refresh after recovery. Initial failures and access loss still show their respective error states. Browser and multi-user behavior remain unverified.

**Extended direct-message reactions**

Web DMs share the searchable emoji picker with room chat, including in the message actions menu. API v2 lists extended reactions while the original list retains six choices. Migration 0109 is generated and unapplied. Web/API TypeScript and Drizzle consistency passed. Runtime behavior remains unverified. See [ADR 0294](decisions/0294-extended-direct-message-reactions.md).

**Web linked image previews**

Room and direct messages offer click-to-load previews for up to three direct HTTPS image links. Previews show the source host, support retry, and request images without a referrer. Web TypeScript passed. Automatic remote loading remains disabled. Browser behavior remains unverified.

**Extended room reactions**

Web adds a searchable picker and pasted emoji reactions. API v2 lists extended reactions while the original list retains the six legacy choices. Migration 0108 is generated and unapplied. Web/API builds and Drizzle consistency passed. Runtime behavior remains unverified. See [ADR 0293](decisions/0293-extended-room-reactions.md).

**Web local audio selection**

The local-file player can opt into conversion to list and switch audio tracks at the current position. The choice applies locally and is used when the owner publishes an HLS stream. Unsupported switches fall back through the transcoder's existing recovery path. Web TypeScript passed. Browser codec behavior remains unverified.

**Web torrent video selection**

Multi-file torrents now show a searchable, paginated list of playable videos. Viewers can choose locally and owners can set the room's file index. An opted-in connection is retained for the same torrent when its file index changes. Web TypeScript passed. Peer playback remains unverified.

**Web relay handoff concurrency**

The owner can cancel relay setup while conversion or publication is preparing.

Publishing now checks the latest room revision before replacing the source and stops if playback changed during preparation. Restoring a local source also checks that the relay is still current. Web TypeScript passed. Live multi-user behavior remains unverified.

**Web relay handoff**

Publishing a local file now loads the resulting relay in the owner's player immediately. A failed room play command displays recovery guidance. The Web production build passed. Live relay playback remains unverified.

**Web and API production builds**

The locked Web dependencies were installed successfully. Web development and production builds now select Webpack for the existing custom configuration, and WebTorrent is externalized on the server. The Web production build completed without compilation warnings, including TypeScript and static generation. The API production build passed. No tests or live verification were run.

**Web room relay completion**

The Web HLS relay releases its capture when the source video ends. Room controls then offer to restore the local source. Web TypeScript passed. Browser playback and multi-user relay behavior remain unverified.

Android discovery controls and pagination now scroll with results. Catalog categories keep their icons visible when labels do not fit. Library actions, history resume labels, upcoming screenings, invitation details and notification grouping follow the current Web workflows. Device notification settings can be opened from the app and are rechecked on return. Offline debug assembly, unit checks and lint passed. No device was connected for this build.

Android now keeps room header actions visible on phones, supports blocking pending friend requests, and uses labeled playback preference selectors. Screen-share audio has a device-level volume control. The HLS relay adds a streaming MediaCodec conversion path and restarts at the new position after a seek. Offline debug assembly, unit checks and lint passed for the integrated source. The latest APK could not be installed because ADB had no connected device.

Android loads the server's browser display presets and offers the available quality choices, with a low-bandwidth fallback for older servers. Offline debug assembly, unit checks and lint passed for the latest source. No device was connected for this build.



**Android browser start options**

The room browser stage reads the server's duration limits and lets the owner request a duration in whole minutes. It also lists operator-approved cloud locations and sizes when available. The server default remains available if options cannot be loaded. Start retries retain the request ID, duration and cloud profile.

**Android peer sharing and media sources**

Android source now includes managed direct invitations, room-scoped WebRTC file ranges, opt-in torrent playback, and authenticated HLS relay playback. A local AVC/AAC relay publisher is available for compatible files. The remux path requires ordered samples. Device-codec conversion is available for compatible unsupported tracks and as a retry for reordered samples. LiveKit sharing remains available. Current build and runtime evidence is tracked in [Android acceptance](ANDROID_ACCEPTANCE.md).

**Android room controls and recovery**

The native client adds room queue search, watchlist title editing, temporary-room extension, compact watchlist actions, direct-call audio routing and expanded Help. Account-scoped tab snapshots remain visible during refresh. Notification suppression and outbox wake-ups were corrected. Offline debug assembly and unit checks passed. The latest debug APK installed and launched on the Tecno device. Earlier device checks also confirmed synthetic video upload, original playback, PiP entry and deletion. Lint and release packaging are being checked. See [Android acceptance evidence](ANDROID_ACCEPTANCE.md) for limits.

The current source comparison with WatchParty is in [the port map](WATCHPARTY_PORT_MAP.md). It distinguishes adapted features, active work and optional upstream components.

**Room watchlist titles, queue search and temporary rooms**

Room owners and original item authors can edit shared watchlist titles while they remain members. The API updates media-pick revisions when needed. Web provides queue filtering without changing action indices. Owners can extend an unexpired temporary room to 24 hours from the current time. OpenAPI now describes room activities, room media playback and message attachments. Runtime behavior remains unverified.

**Private HLS and thumbnail object storage**

The S3-compatible driver now publishes validated HLS files and thumbnails under attempt-scoped keys. The API reads only the committed attempt and the worker fences local promotion. Migration 0104 is generated and unapplied. See [ADR 0285](decisions/0285-private-rendition-object-storage.md). Live provider and crash recovery behavior remain unverified.

**Private media originals in object storage**

The optional S3 driver also stores newly assembled private media originals. The API supports authorized range reads and the worker verifies remote originals before staging them for processing. Existing local originals remain readable. See [ADR 0284](decisions/0284-private-media-original-object-storage.md). Live provider behavior remains unverified.

**Private attachment storage and shared-browser text entry**

The API supports optional private S3-compatible storage for new message attachments, with local staging and legacy local reads. Web can send bounded ASCII text through the shared-browser controller channel. Chromium's managed policy disables non-proxied WebRTC UDP. See [ADR 0282](decisions/0282-private-attachment-object-storage.md) and [ADR 0283](decisions/0283-shared-browser-text-entry.md). Live provider and browser behavior remain unverified.

**Desktop private-media cache and YouTube buffering**

Desktop offers an opt-in, account-scoped cache for verified private downloads, with bounded storage and explicit clearing. Web reports sustained YouTube buffering to the existing opt-in room pause policy. Web TypeScript, desktop Vite build and offline locked Cargo check passed. Native cache and live playback behavior remain unverified. See [ADR 0281](decisions/0281-desktop-private-media-cache.md).

**Android private playback picture-in-picture**

The private library player now supports native PiP with video geometry and lifecycle-aware eligibility. Offline debug assembly, unit checks and lint passed. The APK installed and launched on the Tecno device. Its library was empty, so live private PiP could not be exercised.

**Optional direct-message retention**

The API can expire direct-message content using an explicitly configured retention period. It preserves tombstones and sequence positions, removes pins and reactions, and queues attachment cleanup. Migration 0103 adds the expiry index and is generated only. API TypeScript and Drizzle consistency checks passed. Runtime behavior remains unverified. See [ADR 0280](decisions/0280-direct-message-retention.md).

**Android message pins and notification revalidation**

Android now supports shared direct-message pins with access-revocation handling, conditional private notification pages and responsive piano keyboard controls. Offline assembly, unit checks and lint passed. The APK installed on the Tecno device. Home, room, chat, activity picker and notification navigation were inspected across the recent builds. Live pin synchronization and piano audio remain unverified.

**Private playback, download cancellation and API descriptions**

Web private-library playback exposes HLS audio selection and capability-gated picture-in-picture using the room controls. Desktop private-media downloads can be canceled with native partial-file cleanup and account-scoped cancellation. OpenAPI now describes targeted room invitations and email changes. The shared-browser gateway closes late upstream WebSocket upgrades after a timeout or revocation. See [ADR 0279](decisions/0279-desktop-download-cancellation.md).

API, Web and gateway TypeScript checks, the desktop Vite build and offline locked Cargo check passed. Native and browser behavior remain unverified. Vite reported existing large-chunk warnings.

**Android call recovery and shared previews**

Calls now reflect LiveKit reconnection and cancel pending joins safely. Shared links have a sandboxed preview and external fallback, media processing refreshes while active, and browser owner controls sit below the viewport. Offline assembly, unit checks and lint passed. The APK installed on the Tecno device. The notification shade prevented inspection of the new screens.

**Shared direct-message pins and conditional notifications**

Web and desktop now let either active conversation participant pin or unpin messages for both. The API enforces current friendship, a 50-pin limit, and deletion cleanup. Migration 0102 is generated and has not been applied to a live database. Notification pages now support authorized ETag revalidation with a bounded Web memory cache. See [ADR 0278](decisions/0278-direct-message-pins.md) and [ADR 0277](decisions/0277-conditional-notification-pages.md).

**Piano keyboard layout and focus**

Fixed corrupted activity punctuation and piano controls. Web and desktop piano now use two rows on wider screens, with octave navigation and selectable keyboard rows. Piano focus prevents playback fullscreen shortcuts from intercepting notes. Web and desktop TypeScript checks and the desktop Vite build passed. Visual and audio behavior remain unverified on devices.

**Android processed sharing and activity controls**

Android now offers the room library picker and checks processed H.264 readiness for sharing. The shared browser connects automatically to running sessions and reconnects after foregrounding. Activity actions and arcade controls use compact layouts with game rules and standings. Offline debug assembly, unit checks and lint passed. ADB disconnected before this APK could be installed.

**Desktop microphone level and installer signing**

Desktop room voice now offers outgoing microphone attenuation when push-to-talk is off. The microphone processor shares the mute command queue and gates the capture input and processed output on mute. Manual Windows packaging can optionally Authenticode-sign installers and verify SHA-256 sidecars. Signing requires configured secrets and a timestamp service. Automatic updates remain open.

**Desktop launch, window state and push-to-talk**

The desktop app persists normal window bounds and maximized state, restores them against available monitors, and offers a device-local choice to open visibly or in the tray. Windows room voice now has opt-in global Ctrl+Shift+Space push-to-talk with session-fenced events and a muted microphone preparation path. The API OpenAPI descriptions now cover room queues, realtime media, viewer playheads, media picks, guest access and direct reactions/typing. API TypeScript, desktop TypeScript/Vite production build and offline locked Cargo check passed. Native Windows behavior remains unverified. See [ADR 0276](decisions/0276-desktop-window-and-push-to-talk.md).

**Android room recovery and mobile controls**

Android now uses unified notification preferences, recovers private playback according to available formats, handles room access loss and resync, and improves compact room, queue and chat controls. Live streams avoid unbounded room-clock seeks. Offline debug assembly, unit checks and lint passed. The APK was installed on the Tecno device and room/chat navigation was exercised. The France 24 stream reported a connection failure, so decoded playback remains unverified.

**Activity stage controls and piano**

Web and desktop activity controls now sit in the toolbar. The stage no longer repeats the Activities button or reserves a large minimum height. Piano navigation covers MIDI 21–108 on Web, desktop and Android. Shared arcade controls and Web game styles were simplified. Web, desktop and API TypeScript checks and the desktop Vite production build passed. Native audio and visual behavior remain unverified.

**Windows system notifications and media compatibility**

The desktop app offers opt-in Windows toasts for new activity while running. It checks the installed Start menu identity and Windows notification settings, respects account preferences, and keeps notification text generic. Other desktop platforms do not offer this option. Offline locked Cargo check passed. The subsequent desktop TypeScript and Vite production build passed after the piano changes landed. See [media compatibility](MEDIA_COMPATIBILITY.md) for source-based format and subtitle limits.

**Administrative processing diagnostics**

Restricted service health now reports current failed processing jobs by sanitized error category, with the latest failure time. It exposes no owner IDs, filenames or raw worker errors. API and Web TypeScript checks passed. Database and browser behavior remain unverified.

**Manual release packaging**

Manual GitHub Actions workflows now prepare Windows NSIS/MSI installers and a Web/API source-and-build bundle with a checksum. Container CI also builds the shared-browser supervisor; its local build passed. The packaging workflows have not been run. No services were deployed or published. See [Web/API packaging](WEB_API_RELEASE_ARTIFACT.md) and [Windows packaging](development/WINDOWS_DESKTOP_PACKAGING.md).

**Processed room media and export contracts**

Web and desktop can share processed MOV, M4V and MKV videos through authenticated HLS when a compatible rendition is ready. The API checks ownership and readiness, and refuses queue playback if an HLS-only share loses its rendition. OpenAPI now describes account exports v2-v10. API, Web and desktop TypeScript and offline desktop Cargo checks passed. Live playback and export responses remain unverified.

**VPS shared-browser startup**

The staged supervisor removes the unpacked startup helper introduced in ADR 0263. The deployed worker again installs both required managed extensions and passes the public start, signaling and stop smoke. Browser media and effective filtering still need a live check. WatchParty's prestarted worker pool is a separate approach to reducing cold-start latency.

**Desktop room recovery and private playback**

Desktop queues support moving items to either end. Room playback and queue updates use the existing authenticated room event stream, with authoritative refreshes and polling fallback. Room presence uses scoped leases and respects hidden status. The private library can play processed HLS when the original format is unsupported. Reaction refreshes preserve pending writes. Desktop and Web TypeScript checks and offline desktop Cargo check passed. Native playback and realtime behavior remain unverified.

**API contract coverage**

OpenAPI now describes additional identity, room, messaging, media, direct-call and provider-search operations. Runtime validation remains authoritative and some operations still have partial schemas.

**Android chat, playback and watchlist parity**

Room chat now confirms moderation deletions, toggles pins, and refreshes reactions for older messages. Room and direct-message composers select multiple files and upload on send, with per-file retry and removal. Media entry combines links and YouTube search, and native playback adds local volume, diagnostics and video-sized PiP. Discovery adds a genre browser. Registered accounts expose discovery privacy and export v10. Watchlists revalidate with ETags and keep account-scoped in-memory snapshots across tabs.

Offline debug assembly, unit checks and lint passed. The final assembly also passed after removing compiler warnings. ADB disconnected before the latest APK could be installed. Live interactions remain unverified.

**Readiness, upload coordination and privacy**

API readiness checks the configured Redis rate limiter alongside PostgreSQL. Upload finalization is coordinated across API replicas. Room-mention notifications are acknowledged through explicit message reads, and room presence respects hidden status. See [ADR 0274](decisions/0274-readiness-and-upload-coordination.md).

**Private playback and session consistency**

The Web private library opens processed MOV, M4V and MKV uploads through HLS, with processing and recovery states. Direct-message read receipts respect returned pages, and room reactions refresh after reconnect without overwriting pending changes. API session validation and profile reads share one query. See [ADR 0273](decisions/0273-session-profile-snapshot.md).

**Queue controls, media cancellation and browser recovery**

Web room queues can move items to either end with revision checks. Queued media jobs can be canceled without Redis, and stale worker deliveries cannot cancel a newly active attempt. Shared-browser recovery checks authenticated supervisor status and revokes confirmed dead sessions. Watch-history deletion now shares the account lock used by writes. See [ADR 0272](decisions/0272-shared-browser-status-recovery.md).

**Database pool monitoring and browser termination audit**

The restricted service-health view can show local API PostgreSQL pool counters. Shared-browser idle shutdown and permission cleanup now resolve pending termination audits when a session ends. Desktop notification preferences use the unified API. Web room playback refreshes its authoritative state on event-stream connection, reconnection and network recovery. See [ADR 0271](decisions/0271-database-pool-monitoring.md).

**Unified notification preferences and admin activity**

Web now presents social, media and security notification preferences together using the authenticated unified API. The web-only admin overview includes a 90-second active-room count. Web call retries use jitter and pause while offline. Private upload expiry rechecks the session under lock before deleting files. API and Web typechecks passed. See [ADR 0269](decisions/0269-unified-notification-preferences.md) and [ADR 0270](decisions/0270-admin-active-room-count.md).

**Android room and client parity batch**

Room stages retain player and shared-browser composition across view changes. Keyboard sizing stays stable, and expanded windows have an adjustable conversation pane. Account and notification sections, discovery artwork and details, room invitation management, watchlist-to-queue actions, and direct-message actions/search were updated. Direct messages prefer authenticated Socket.IO with SSE fallback. Offline debug assembly, unit checks and lint passed. The APK was installed on the Tecno. Live behavior remains unverified.

**Configurable HLS targets and conditional watchlists**

The media processor accepts bounded per-profile bitrate targets through both Compose configurations. Personal and room watchlists support authorized conditional reads with a per-view in-memory Web cache. API, Web and processor typechecks and Compose configuration checks passed. Live encoding and conditional requests remain unverified. See [ADR 0267](decisions/0267-configurable-hls-targets.md) and [ADR 0268](decisions/0268-conditional-watchlists.md).

**Discovery privacy, realtime recovery and media cleanup**

Registered accounts can hide from exact username search. Visible recent participants can still send requests. Web and desktop expose the setting and account export v10 includes it. Migration 0101 is required. See [ADR 0266](decisions/0266-username-discovery-privacy.md).

Web realtime streams retry authorized Socket.IO subscriptions with bounded jitter while retaining SSE fallback. Media reconciliation rechecks ownership and active jobs before removing rendition directories. API, Web and desktop typechecks, offline Cargo check and migration consistency passed. Live behavior remains unverified.

**Source comparison and low-bandwidth changes**

The local reference and Watch source were compared across rooms, media, shared browser, accounts, social features and discovery. See the [source comparison](REFERENCE_SOURCE_COMPARISON.md) for differences. Web connection probes now share one subscription and pause while hidden. The offline shell retries public connectivity and can restore navigation. API gzip negotiation currently covers public OpenAPI JSON only. API and Web typechecks passed. Live browser recovery remains unverified.

**Android adaptive room navigation**

Stage and side navigation measure labels at the current font scale and choose full labels, short labels or icons as space permits. Accessible names remain available. Offline debug assembly and Tecno installation passed. Visual inspection of the latest layout remains open.

**Android deletion schedules and browser search**

Private library videos can schedule or remove permanent deletion using local date and time pickers. The shared browser accepts addresses and searches with a saved DuckDuckGo or Google preference. Offline debug assembly passed and the APK was installed on the Tecno. Live API and browser behavior remain unverified.

**Media processing host preflight**

A read-only Linux preflight checks the Compose host configuration, private directory ownership and permissions, path separation and available space. It does not start services or verify connectivity. See [ADR 0263](decisions/0263-media-processing-host-preflight.md).

**Adaptive room toolbar labels**

Desktop room stage buttons retain their names, with shorter labels during space-constrained calls and icons on narrow phones. Fullscreen retains its reserved space. See [ADR 0265](decisions/0265-adaptive-room-toolbar-labels.md).

**Room toolbar and catalog artwork**

Room fullscreen controls now retain their top-row position when call and stage controls wrap. Web and desktop catalog illustrations use responsive, lazy-loaded WebP assets. Typechecks and representative visual review passed. See [ADR 0264](decisions/0264-room-toolbar-and-catalog-artwork.md).

**Shared browser viewport and startup**

Web shared-browser controls now sit below the display, with contained video and a fully released chat track in theater mode. The Watch address field offers Google and DuckDuckGo. Worker startup is configured to dismiss the SponsorBlock install help tab. Live worker verification remains pending. See [ADR 0263](decisions/0263-shared-browser-viewport-and-startup.md).

**PostgreSQL transaction query ordering**

Account export, room seat counting, screening serialization and account-deletion room discovery now await queries on their transaction connection sequentially. The API build passed. Staging logs contained a pg overlapping-query deprecation warning. Its originating call was not established. See [ADR 0262](decisions/0262-postgres-transaction-query-ordering.md).

**Android microphone level**

Call settings now include a 0–100% microphone level control. The LiveKit input callback attenuates microphone PCM before optional device-audio mixing. An isolated offline debug build passed and the APK was installed on the Tecno. Live call audio remains unverified.

**Private media recovery tooling**

The recovery scripts can copy the full private media root into a new backup directory with a SHA-256 manifest and restore it into a new isolated directory. Pair the backup with a PostgreSQL dump during a write freeze. Script syntax checks passed. A real restore and application-level verification remain outstanding. See [ADR 0261](decisions/0261-private-media-recovery.md).

**Web private-library drag and drop**

The Web library accepts one dropped video and starts the existing private resumable upload flow. The file picker remains available. Multiple files and empty files are rejected. Interactive browser behavior remains unverified.

**Private media deletion schedules and HLS stream copy**

Web owners can opt into permanent deletion of a private video between one minute and 365 days ahead, or remove the schedule before deletion starts. The API claims due assets and retries interrupted cleanup. Migration 0100 is required. Desktop and Android accept the new response field. The processor can copy compatible H.264 video after a bounded keyframe check and validates output before promotion.

API build and migration consistency, Web and desktop TypeScript, desktop offline Cargo, Android offline Kotlin compilation and media processor TypeScript passed. Live deletion, concurrent updates and FFmpeg playback remain unverified. See [ADR 0258](decisions/0258-private-media-deletion-schedule.md) and [ADR 0259](decisions/0259-hls-stream-copy-eligibility.md).

**Android recent participants**

The native Friends screen now loads the privacy-filtered recent participant list on demand and supports friend requests with relationship states. The response is validated against the web contract. Offline debug assembly passed and the APK was installed on the Tecno; live account behavior remains unverified.

**Staging source release**

The VPS now runs API, Web and supervisor from committed source `8afd8174` at `/opt/watch-release-staging.Upd5j0h8`. Migrations `0094`–`0097` are applied after a validated backup; API and Web health, versioned API readiness and OpenAPI, authenticated Socket.IO WebSocket connection and `/shared-browser/` session start, signaling and cleanup passed. The release predates later commits, and browser UI, audible shared-browser output, effective filtering, isolation and revocation remain unverified. See [ADR 0257](decisions/0257-staging-source-release.md).

**Low-bandwidth HLS profiles**

New and reprocessed first-party media can include 144p and 360p renditions. Web, desktop and Android accept both profiles. Extreme HLS quality targets 144p when available, with the lowest existing level as fallback. External DASH retains its previous 240p floor. Migration 0099 is required. API build and migration consistency, Web and desktop TypeScript, media processor and worker TypeScript, offline Cargo check and Android Kotlin compilation passed. Live transcodes and playback remain unverified. See [ADR 0256](decisions/0256-low-bandwidth-hls-profiles.md).

**Android shared-browser touch input**

The viewer supports tap, drag, two-finger scrolling, long-press right-click and mouse buttons. It releases held input when control is lost. The bundled viewer was rebuilt locally and JavaScript syntax and offline debug assembly passed. Live interaction remains unverified.

**Android public browser gateway**

Android now validates the public gateway origin and scoped cookie from the authenticated grant response. It no longer assumes the API and gateway share an origin. Offline assembly, unit checks and lint passed, and the APK was installed on the Tecno. Live gateway playback remains unverified. See [ADR 0252](decisions/0252-desktop-shared-browser-viewer.md).

**Recent participants**

Friends now lists recent visible co-participants without exposing room identifiers. API filters guests, hidden presence and blocked accounts, retains records for 30 days and cleans up on block or deletion. Migration 0098 is required. See [ADR 0254](decisions/0254-recent-participants.md).

**Web microphone level**

Room calls now offer a per-call microphone attenuation control using a LiveKit audio processor. It leaves screen and playback audio unchanged. Live audio behavior remains unverified. See [ADR 0255](decisions/0255-web-microphone-level.md).

**API call, social and administration schemas**

Generated OpenAPI now describes direct calls, friends, blocks, presence, media processing and administration operations. API build passed. Served schema delivery remains unverified. See [ADR 0253](decisions/0253-call-social-admin-openapi.md).

**Android cached-session and chat focus**

Temporary session failures retry in the background. Manual refresh is available in Connection status without a banner shifting every screen. Room chat scrolls the full composer above the keyboard. The latest APK was installed on the Tecno; the system status bar, home without the banner, and keyboard composer were visually inspected. Offline assembly, unit checks and lint passed.

**Android incoming camera voice priority**

Room calls can pause incoming camera subscriptions after 15 seconds of very poor reported link bandwidth and restore them after 30 seconds of recovery. Audio, screen shares and local cameras are unchanged. Offline debug assembly passed. Live call behavior remains unverified. See [ADR 0248](decisions/0248-web-voice-priority.md).

**Desktop shared-browser viewer**

Desktop now includes a Neko viewer, controller-gated input and navigation. A native loopback bridge keeps the gateway cookie out of the WebView and renews short-lived grants. Desktop and Web production builds, API build and offline Cargo check passed. Live WebView and WebRTC behavior remains unverified. See [ADR 0252](decisions/0252-desktop-shared-browser-viewer.md).

**Android automatic audio fallback**

Room and private-library players can opt into audio on supported first-party HLS after 15 seconds of low reported link bandwidth. Video returns after 30 seconds of recovery. Manual selection disables fallback. Offline debug assembly passed. Live playback and bandwidth savings remain unverified. See [ADR 0246](decisions/0246-web-automatic-audio-fallback.md).

**Watchlist OpenAPI**

Personal and room watchlist list, add and remove operations now have OpenAPI schemas. API build passed. Served delivery remains unverified. See [ADR 0250](decisions/0250-watchlist-openapi.md).

**Web voice priority**

An opt-in call setting pauses incoming camera subscriptions after 15 seconds of very poor browser estimates and restores them after 30 seconds of recovery. Audio, screen sharing and local capture are unaffected. Live call behavior remains unverified. See [ADR 0248](decisions/0248-web-voice-priority.md).

**Watch-history OpenAPI**

List, record, remove and clear operations now have request and response schemas. API build passed. Served delivery remains unverified. See [ADR 0249](decisions/0249-watch-history-openapi.md).

**Android system status bar and outbox recovery**

Android now uses the platform window configuration for the visible status bar. Outbox retries temporary identity failures and rechecks the account before resending. Offline debug assembly, unit checks and lint passed. Device appearance and live outage recovery remain unverified.

**Discovery OpenAPI coverage**

Discovery OpenAPI schemas for trending, search, genres, browse and details are in source. API typecheck and build passed. Served document delivery remains unverified.

**Web automatic audio fallback**

An opt-in player control switches supported first-party HLS video to its authorized audio playlist after 15 seconds of a sustained slow browser estimate. It returns to account quality after 30 seconds of recovery. Manual quality selection disables it. Live behavior remains unverified. See [ADR 0246](decisions/0246-web-automatic-audio-fallback.md).

**Android shared-browser media progress**

The Neko viewer detects stalled video on the foreground page, recovers when playback advances, and disables remote input until media plays. The bundled viewer was rebuilt locally. JavaScript syntax checks, offline assembly, unit checks and lint passed. Live WebRTC recovery remains unverified. See [ADR 0242](decisions/0242-shared-browser-media-recovery.md).

**Account audio-only playback preference**

The account Data Saver setting now includes Audio only across Web, desktop and Android. Supported first-party HLS uses a separate authorized audio playlist, with per-player overrides and video recovery. Other adaptive sources target low video quality where supported. API build, typecheck and migration consistency, Web typecheck/build/asset budgets, and desktop TypeScript/offline Cargo checks passed. Android debug assembly passed. Live playback and bandwidth savings remain unverified. Migration 0097 is required. See [ADR 0245](decisions/0245-account-audio-only-preference.md).

**Web outbox identity recovery**

Room chat and direct messages retry transient account verification failures with bounded backoff. Web typecheck, build and asset budgets passed. Live recovery remains unverified. See [ADR 0243](decisions/0243-web-outbox-identity-recovery.md).

**Shared-browser media recovery**

Web clears transient transport failures after playback resumes and detects visible-page streams that stop progressing. Web typecheck, build and asset budgets passed. Live WebRTC recovery remains unverified. See [ADR 0242](decisions/0242-shared-browser-media-recovery.md).

**Android shared-browser credential renewal**

Android retries transient renewal failures while the current grant remains valid. Expiry, permanent errors and failed role changes disconnect the viewer. Offline assembly, unit checks and lint passed. Live renewal remains unverified. See [ADR 0239](decisions/0239-shared-browser-credential-renewal.md).

**Web installation guidance**

Help offers a user-initiated install prompt where supported and manual guidance otherwise. Web typecheck, build and asset budgets passed. Browser installation remains unverified. See [ADR 0241](decisions/0241-web-install-guidance.md).

**Desktop playback completion and SSE schemas**

Desktop uses the owner-authorized completion operation for native and YouTube playback. OpenAPI describes room and direct-message event payloads through x-sse-events. Desktop TypeScript and offline Cargo check, API typecheck and build passed. Native playback and served OpenAPI remain unverified. See [ADR 0240](decisions/0240-desktop-completion-and-event-schemas.md).

**Android playback completion**

Native video and YouTube completion now use the owner-authorized, revision-checked API. The client refreshes before pausing after an uncertain result. Offline assembly, unit checks and lint passed. ADB is disconnected, so installation and live queue advancement remain unverified. See [ADR 0238](decisions/0238-web-playback-completion.md).

**Shared-browser credential renewal**

Web retries transient renewal failures before grant expiry and disconnects on expiry, permanent errors or failed role changes. Web typecheck, production build and asset budgets passed. Live reconnection remains unverified. See [ADR 0239](decisions/0239-shared-browser-credential-renewal.md).

**Web playback completion**

Web native and YouTube players report completion to an owner-authorized API operation. It advances a valid next queue item or pauses at the end, with revision checks and identified retries. API and Web production builds, Web typecheck, desktop TypeScript and Web asset budgets passed. Live multi-client playback and device consent remain unverified. See [ADR 0238](decisions/0238-web-playback-completion.md).

**Android guest playback recovery and clocks**

Guest rooms now retry transient failures with bounded backoff, disable controls during reconnect, and clear cached media after one minute without revalidation. Native guest video synchronizes while foregrounded, with local volume, fullscreen and retry controls. Room and guest playback use a shared monotonic clock estimate. Offline assembly, unit checks and lint passed. The device disconnected before the latest APK could be installed. Live playback remains unverified. See [ADR 0234](decisions/0234-guest-room-recovery.md) and [ADR 0235](decisions/0235-web-monotonic-playback-clock.md).

**Playback clocks, supervisor recovery and notification API descriptions**

Web playback uses a monotonic time source and discards stale offset samples after a large clock step. Linux supervisor state locking uses a kernel-held flock that releases after a crash. Existing legacy lock files require a one-time operator migration. Notification and Web Push OpenAPI schemas cover existing operations. API and supervisor builds, Web typecheck and production build, and Web asset budgets passed. Live clock changes, Linux lock migration and served OpenAPI remain unverified. See [ADR 0235](decisions/0235-web-monotonic-playback-clock.md), [ADR 0236](decisions/0236-linux-supervisor-state-lock.md) and [ADR 0237](decisions/0237-notification-openapi.md).


**Web guest-room recovery and screening API descriptions**

Guest rooms retry transient failures with backoff, disable controls during reconnect, and clear cached room media after prolonged failed revalidation. Native guest video corrects drift and guards play attempts. OpenAPI now describes screening list, create, RSVP and cancel operations. API and Web builds, Web typecheck and asset budgets passed. Live guest reconnection and generated document delivery remain unverified. See [ADR 0234](decisions/0234-guest-room-recovery.md).


**Android system status bar and buffering pauses**

Android shows the platform status bar and reserves safe drawing space for system bars and cutouts. Room owners can configure buffering pauses, and foreground Media3 playback reports sustained buffering against the current room revision. Offline assembly, unit checks and lint passed. The APK installed on Tecno. The device was locked, so visual and live multi-client behavior remain unverified. Buffering requires API migration 0096. See [ADR 0233](decisions/0233-room-buffering-pause.md).

**Room buffering pauses**

Room owners can opt into pausing playback when a signed-in member’s native Web video buffers for a sustained interval. The API checks recent room presence and the playback revision, and limits pauses to once per minute. Resuming is manual. API and Web typechecks and builds, migration consistency and Web asset budgets passed. Live interaction remains unverified. See [ADR 0233](decisions/0233-room-buffering-pause.md).

**Web playback synchronization recovery**

Paused native video seeks to the authoritative position and stale play promises cannot replace current playback feedback. Web typecheck and production build passed. Browser behavior remains unverified See [ADR 0232](decisions/0232-web-playback-recovery.md).

**Media worker cancellation recovery**

The worker bounds its wait for an isolated processor acknowledgement and reconciles abandoned acknowledged attempts. Worker typecheck and build passed. Live recovery remains unverified See [ADR 0231](decisions/0231-media-worker-cancellation.md).

**Shared-browser read-only health checks**

Supervisor health checks verify existing networks and policy volumes without recreating missing resources. Typecheck and diff checks passed. Live Docker behavior remains unverified See [ADR 0230](decisions/0230-read-only-browser-health.md).

**Android room touch seeking**

Native room video now accepts authorized double-taps and horizontal swipes to seek. Gestures are bounded to the video duration and leave vertical scrolling available. Offline assembly, unit checks and lint passed with 0 errors. The APK installed on Tecno. Touch interaction and live synchronization remain unverified. See [ADR 0225](decisions/0225-web-touch-seek.md).

**Web player volume shortcuts**

With the player focused, M toggles local mute and the up and down arrows adjust volume for native video and YouTube playback. Web typecheck, production build and asset budgets passed. Keyboard interaction remains unverified. See [ADR 0229](decisions/0229-player-volume-shortcuts.md).

**Android streaming service guide**

The room catalog now follows Web's two-step guide. After opening a service, it shows the bundled silent Web illustration with Android consent instructions and a link to call controls. Offline assembly, unit checks and lint passed with 0 errors. The APK installed on Tecno. Video rendering and external-app handoff remain unverified.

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

**Android guest room guide**

Invited guests now see the same two-step room guide as Web after room access loads. They can skip it or replay it from the guest room. Offline assembly, unit checks and lint passed with 0 errors, and the APK installed on the Tecno. The device was locked, so guide interaction remains unverified.

**Realtime handshake limits**

Socket.IO now bounds Engine.IO connections before upgrade and times out incomplete namespace connections after 10 seconds. API typecheck and build passed. Runtime behavior remains unverified. See [ADR 0222](decisions/0222-room-socket-io.md).

**Socket.IO direct messages**

Web inbox, conversation and call wake-ups now prefer authenticated Socket.IO with SSE fallback. API and Web typechecks and builds passed, along with Web asset budgets. Live delivery and revocation remain unverified. See [ADR 0223](decisions/0223-direct-message-socket-io.md).

**Android local performance diagnostics**

Connection diagnostics now offer opt-in window frame measurements and the existing low-memory setting. Measurements stay on the device and stop when the screen leaves the foreground. Offline assembly, unit checks and lint passed with 0 errors. The APK installed on the Tecno. Frame reporting and screen interaction remain unverified.

**Socket.IO room updates**

The API and Web source now support authenticated Socket.IO room updates with authorized SSE fallback. API and Web typechecks, production builds and Web asset budgets passed. Live upgrades and revocation remain unverified. See [ADR 0222](decisions/0222-room-socket-io.md).

**Android versioned transport**

Android selects the public `/v1` boundary using an unauthenticated liveness probe. A 404 permits a healthy legacy endpoint; other failures do not downgrade or replay mutations. Private media, avatars and attachments use the selected boundary. The separate browser gateway remains unversioned. Offline assembly, unit checks and lint passed with 0 errors. The APK installed on the Tecno. The deployed API currently exposes only the legacy route, so live `/v1` behavior remains unverified. See [ADR 0216](decisions/0216-versioned-client-transports.md).

**Web request correlation**

Account, room, direct-message and notification proxies relay validated API request IDs on normalized responses. Web typecheck, build and asset budgets passed. Live forwarding remains unverified. See [ADR 0221](decisions/0221-web-request-correlation.md).

**HTTP request correlation**

The API generates a request ID for each request and includes it in response headers and server-error events when available. API typecheck and build passed. Streaming headers and proxy propagation remain unverified. See [ADR 0220](decisions/0220-http-request-correlation.md).

**Local browser performance diagnostics**

The connection page can observe document navigation and rendering timings locally on request. Web typecheck, production build and asset budgets passed. Browser behavior and representative device measurements remain unverified. See [performance](PERFORMANCE.md).

**Android device status bar**

The app window now inherits Android's device-default theme. The system status bar remains visible with no app-defined color or icon styling. Offline assembly, unit checks and lint passed with 0 errors. The APK installed on the Tecno; the locked device prevented visual confirmation.

**Event stream API documentation**

OpenAPI identifies the room and direct-message responses as server-sent event streams. API build and typecheck passed. Live event delivery remains unverified. See [ADR 0219](decisions/0219-event-stream-api-schemas.md).

**Account and room API schemas**

OpenAPI now describes account authentication responses and room list, creation, joining and detail responses. API build and typecheck passed. Live responses remain unverified. See [ADR 0218](decisions/0218-identity-room-api-schemas.md).

**HTTP error events**

The API records bounded structured server-error events without request bodies, URLs or error messages. Typecheck and build passed. Runtime collection remains unverified. See [ADR 0217](decisions/0217-http-error-events.md).

**Versioned Web and desktop clients**

Web proxies and desktop transport now use `/v1`. API and Web builds and typechecks passed, along with the Web asset budgets and offline desktop Cargo check. Android remains on legacy routes. See [ADR 0216](decisions/0216-versioned-client-transports.md).

**Versioned API boundary**

Public API routes are available under `/v1` alongside existing routes. Internal routes remain unversioned. Build and typecheck passed. Client migration and proxy forwarding remain unverified. See [ADR 0215](decisions/0215-versioned-api-boundary.md).

**Android camera capture quality**

Room calls now follow the account media setting for camera capture, with automatic network estimates and per-room overrides. A device picker selects available front, back and external cameras. Offline assembly, unit checks and lint passed with no errors. The APK installed on the Tecno. Live camera behavior remains unverified.

**Message API schemas**

OpenAPI now describes room and direct-message requests, history and search responses, and query parameters. API typecheck and build passed. Other routes still have partial schema coverage. See [ADR 0214](decisions/0214-message-api-schemas.md).

**Web asset budgets**

A post-build check measures gzipped static JavaScript and CSS for four Web routes. Local artifact measurement and budget checks passed. The baseline revision was not recorded. See [performance](PERFORMANCE.md).

**Database recovery tools**

Guarded PostgreSQL backup and isolated restore scripts are in source. Syntax checks passed. A real restore remains unverified. See [recovery instructions](DATABASE_RECOVERY.md).

**Shared API rate limits**

The remaining administrative, media, notification, screening and history limits now use Redis when configured, with a bounded local fallback when it is absent. API typecheck and build passed. Multi-instance behavior remains unverified. See [ADR 0211](decisions/0211-shared-api-rate-limits.md).

**Platform CI builds**

Path-filtered Web/API, Windows desktop, Android and container build workflows are in source. Security checks cover pnpm advisories and Git history secrets. GitHub execution remains unverified. See [CI](CI.md) and [ADR 0210](decisions/0210-platform-ci-builds.md).

**Android selected files**

Room and direct-message attachments and library subtitle files are read with size limits. Offline assembly, unit checks and lint passed, and the APK installed. File-picker interaction remains unverified.

**Generated API documentation**

The API publishes OpenAPI 3.0 from Nest route metadata at `/openapi.json`. Selected operations have request and response schemas. The build and typecheck passed, and local document inspection found 208 paths with internal routes excluded. See [ADR 0209](decisions/0209-generated-openapi.md).

**Desktop notification and export parity**

Desktop source supports media and account-security alerts, independent preferences and export v9. The production build and offline Cargo check passed. Interactive behavior remains unverified. See [ADR 0208](decisions/0208-desktop-notification-parity.md).

**Android push backend**

The API supports optional FCM delivery with encrypted device tokens and a transactional outbox. Android now registers with the signed-in account and fetches notification content after generic push hints. Offline assembly, unit checks and lint passed with 52 warnings and no errors. The APK installed on the Tecno. Live delivery remains unverified. See [ADR 0207](decisions/0207-android-push-backend.md).

**Room chat retention settings**

Optional API retention soft-deletes old unreported room messages, cleans up attachments and invalidates room views. It defaults to disabled. Typecheck and Drizzle consistency passed. Runtime cleanup remains unverified. See [ADR 0206](decisions/0206-room-chat-retention.md).

**Operational retention settings**

The API accepts separate retention periods for terminal email and push outbox records. Cleanup uses bounded batches and continues when delivery is unconfigured. API typecheck and build passed. Runtime cleanup remains unverified. See [ADR 0205](decisions/0205-operational-outbox-retention.md).

**Android room mention suggestions**

The room composer now suggests matching room members at the caret and inserts the selected username without discarding the rest of the draft. Offline assembly, unit checks and lint passed, and the APK installed on the Tecno. Keyboard interaction remains unverified.

**Notification staging release**

API and Web from d412fff built on the VPS. A private database backup was validated and migrations 0092 and 0093 were applied. Activation was rejected by the execution policy, so the prior API and Web remain active with readiness 200 and 204. See [ADR 0204](decisions/0204-notification-staging-release.md).

**Android account-security notifications and export**

The native feed and background alerts now include password and email changes, with account navigation and a separate preference. Export requests and validates version 9. Offline assembly, unit checks and lint passed, and the APK installed on the Tecno. Live delivery and export remain unverified. See [ADR 0203](decisions/0203-account-security-notifications.md).

**Account security notifications**

Confirmed password resets and email changes create grouped, owner-scoped notifications when enabled. Web displays them and offers a preference. Account export v9 includes the new preference and records. API and Web builds, typechecks and migration consistency passed. Live delivery and migration remain unverified. See [ADR 0203](decisions/0203-account-security-notifications.md).

**Android media-processing notifications and export**

Android includes media completion alerts in the feed and background polling, offers the account preference, and opens the owned asset's processing details. Account export now requests and validates version 8, including the media preference and notification records. Offline assembly, unit checks and lint passed, and the APK installed on the Tecno. Live delivery and export remain unverified.

**Media processing notifications**

The worker creates an owner-scoped notification when a video reaches ready state. Web displays it in the inbox and offers a preference. Account export v8 includes the preference and notification; older exports omit the new kind. API, worker and Web builds and Drizzle consistency passed. Migration 0092 and live processing remain unverified on staging. See [ADR 0202](decisions/0202-media-processing-notifications.md).

**Android shared-browser navigation**

The Android Neko viewer now waits for its input channel and paces keyboard shortcuts and address entry like Web. Address entry rejects custom ports. The checked-in viewer bundle was regenerated, and offline assembly, unit checks and lint passed. The APK installed on the Tecno. Live navigation remains unverified.

**Staging Web room calls**

Two Chromium profiles connected through LiveKit Cloud with synthetic capture devices. Bidirectional audio energy, playing remote audio elements, camera rendering and removal, and owner-leave recovery passed. Disposable resources were removed. Physical devices and screen sharing remain unverified. See [ADR 0201](decisions/0201-staging-room-call-verification.md).

**Android notification navigation**

Background notification taps open the corresponding in-app destination and mark the notification read. Navigation waits for a verified matching account. Polling checks the active session and sign-out clears Watch activity alerts. Offline assembly, unit checks and lint passed, and the APK installed on the Tecno. Notification delivery and taps remain unverified on a signed-in device.

**Android host-stream joining**

Non-owners now join each advertised host stream automatically. A loaded matching local file remains the active playback source until the viewer switches. Offline assembly, unit checks and lint passed, and the APK installed on the Tecno. Live multi-account switching remains unverified.

**Media processing dispatch**

Fixed the PostgreSQL dispatch query and the isolated processor's lifetime after a completed job. The API correction is active on staging with readiness 200. Added a restricted Compose configuration. VPS transcoding remains disabled and unverified. See [ADR 0200](decisions/0200-media-processing-dispatch.md).

**Android default status bar**

The app and splash themes leave status-bar color and icon styling to Android. The system bar remains visible and the window uses the platform's reserved top inset. Offline assembly, unit checks and lint passed, and the APK installed on the Tecno. The device was locked during the latest visual check.

**VPS port and shared-browser activation**

The Web/API and shared-browser stack are active on staging with migrations through 0091. Chromium decoded video over UDP TURN and visibly loaded the requested page. Two-account controller assignment and revocation passed. Audio output and effective filtering remain unverified. See [ADR 0199](decisions/0199-staging-port-and-browser-navigation.md).

**Android network and backup security**

Debug and release builds now share the system certificate trust configuration and restricted cleartext policy. App data is explicitly excluded from cloud backup and device transfer. The fixed VPS health endpoint responded successfully from the host. Device TLS and backup behavior remain unverified.

**Android room chat and player layout**

Host-stream configuration is available in player settings from a direct title-row action, keeping the full form out of the space between video and chat. Message composer actions use transparent backgrounds and the room placeholder matches Web.

**Android room stage navigation**

The room toolbar now opens Player, Media, Activities, Call media and Virtual browser directly. Narrow layouts show accessible icons without stacked labels. Offline assembly, unit checks and lint passed. Device layout remains unverified.

**Android activity artwork**

The Android catalog now uses the Watch illustrations from the Web activity and room-tool catalog. Offline assembly, unit checks and lint passed, and the APK installed over ADB. On-device layout remains unverified.

**Shared contract production builds**

Shared contract runtime imports now resolve in the Next production bundler and the CommonJS API. API and Web Linux production builds and all four related TypeScript checks passed. See [ADR 0198](decisions/0198-shared-contract-bundler-resolution.md).

**Android event stream recovery**

Direct-message lists refresh when their stream connects or reconnects. SSE retries use capped jittered backoff and retain event IDs only after a complete event block. Live recovery remains unverified.

**Android automatic playback quality**

Room and private-library playback now combine account quality limits with the device's reported default-network link bandwidth. Explicit quality choices override the automatic limit. Offline assembly, unit checks and lint passed. Network transitions and actual data use remain unverified.

**Android playback clock and ordering**

Room playback estimates server offset from recent request round trips and retains the lowest-latency sample. Empty or older responses no longer replace a loaded playback snapshot. Live timing remains unverified.

**Web DASH data saver**

Automatic DASH quality now follows the account preference and available network caps. Manual choices remain available. Web TypeScript passed. Live playback remains unverified. See [ADR 0197](decisions/0197-web-dash-data-saver.md).

**Android system status bar and room playback fallback**

The Android theme explicitly keeps the native status bar visible with light system icons on the app's black background, including during startup. Room playback can retry an authorized original file after its HLS master fails. Offline debug assembly, unit checks and lint passed with zero lint errors. The APK was installed over ADB. The device was locked, so appearance and live fallback still need verification.

**Web event stream recovery**

Room and direct-message streams retry terminal failures with bounded backoff and jitter. Direct-message state refreshes on connection. Web TypeScript passed. Live recovery remains unverified. See [ADR 0196](decisions/0196-web-event-source-recovery.md).

**Web room private HLS fallback**

The room player attempts the authenticated original file after a first-party HLS failure without changing shared playback state. Web TypeScript passed. Live fallback remains unverified. See [ADR 0195](decisions/0195-web-room-private-hls-fallback.md).

**Stable room media source selection**

The API persists the private original or ready HLS URL when selecting a queue item. Processing completion no longer changes active playback without a revision. API TypeScript passed. See [ADR 0194](decisions/0194-stable-room-media-source.md).

**Web playback clock and ordering**

Web preserves loaded playback against stale empty responses and prefers recent low-round-trip clock samples over stream timestamps. TypeScript checking passed. Network timing and live synchronization remain unverified. See [ADR 0193](decisions/0193-web-playback-clock-and-ordering.md).

**Desktop room read receipts**

Desktop chat now advances read positions while the latest messages are visible and displays read-through counts for the author's recent messages. TypeScript and offline Cargo checks passed. Native behavior remains unverified. See [ADR 0192](decisions/0192-desktop-room-read-receipts.md).

**Desktop HLS audio only**

The room and private library players offer local Audio only for authorized first-party HLS with separate audio playlists. Desktop and Web TypeScript checks passed. Native playback and network savings remain unverified. See [ADR 0191](decisions/0191-desktop-hls-audio-only.md).

**Desktop private HLS playback**

Desktop library and room-shared private videos prefer authorized HLS when available and fall back to the original file on fatal playback errors. Desktop TypeScript, Vite build and offline Cargo check passed. Native playback remains unverified. See [ADR 0190](decisions/0190-desktop-private-hls.md).

**Android room sources and browser recovery**

The native room player and queue form offer the Web reference examples. Shared-browser start retries retain the request ID for uncertain outcomes and restore the selected display preset with saved UI state. Offline debug assembly, unit checks and lint passed, and the APK installed over ADB. Lint reports 0 errors, 50 warnings and 8 hints. Device playback and lost-response recovery remain unverified. See [ADR 0186](decisions/0186-room-example-sources.md) and [ADR 0189](decisions/0189-web-shared-browser-start-replay.md).

**Android HLS and shared-browser media**

Watch-hosted HLS switches to a validated separate audio playlist in Android, preserving local position, rate and pause state. Track changes and return to video are supported, including video fallback on failure or timeout. Offline assembly, unit checks and lint passed, and the APK installed over ADB. The bundled Neko transport includes the repository's remote audio and video patch. Network use, audible output and live room synchronization remain unverified. See [ADR 0185](decisions/0185-first-party-hls-audio-only.md).

**Web shared-browser start replay**

The Web client retains a start request ID across uncertain failures and handles terminal replays. Live recovery remains unverified. See [ADR 0189](decisions/0189-web-shared-browser-start-replay.md).

**Web settings and subtitle navigation**

Room settings now links to cover, join and moderation pages and shows the current cover. Library and room-queue subtitle managers link to subtitle search. Live navigation and provider imports remain unverified. See [ADR 0188](decisions/0188-web-room-settings-navigation.md).

**Web room read counts**

The existing chat heading displays authorized read-through counts for recent authored messages. Live multi-account verification remains open. See [ADR 0187](decisions/0187-web-room-read-count-display.md).

**Room source examples**

The Web room source form can fill a link and title from a small set of reference-inspired examples. External playback remains unverified. See [ADR 0186](decisions/0186-room-example-sources.md).

**First-party Web audio-only playback**

Web source offers manual audio-only playback for first-party HLS VOD with separate audio renditions. The processor now produces one even for single-track uploads. Web, API and processor typechecks and Drizzle consistency passed. Migration 0091, reprocessing existing single-track assets and browser verification remain pending. See [ADR 0185](decisions/0185-first-party-hls-audio-only.md).

**Shared room and social rate limits**

Room and social operations now use the shared limiter when Redis is configured. Redis bucket tracking is separated by scope. API typechecking passed. Live Redis verification remains open. See [ADR 0184](decisions/0184-shared-room-social-limits.md).

**Shared-browser overlapping grants**

API issuance preserves existing grants within a per-account limit. The gateway isolates Neko identities by grant and retires idle identities. API and gateway typechecks passed. Live rotation and revocation remain unverified. See [ADR 0183](decisions/0183-shared-browser-overlapping-grants.md).

**Conditional Web queue requests**

The Web client can reuse a queue snapshot after the authorized proxy confirms its content hash. Typechecking passed. Live browser and authorization checks remain open. See [ADR 0182](decisions/0182-conditional-web-queue-requests.md).

**Public Web build asset cache**

The production worker now caches requested public immutable build assets within a bounded cache. Private responses remain excluded. JavaScript syntax checks passed. Browser behavior remains unverified. See [ADR 0181](decisions/0181-public-build-asset-cache.md).

**Desktop playback request replay**

Desktop playback commands and queue advancement now send stable request IDs and retry transient transport failures once. Desktop TypeScript and offline Rust checks passed. Live replay remains unverified. See [ADR 0175](decisions/0175-playback-request-replay.md).

**Android room chat history**

Room chat retains loaded pages, scroll position and drafts across tabs. New messages are fetched incrementally, with a jump-to-latest control while reading older messages. Edits and visibility changes reconcile loaded messages. Device interaction remains unverified.

**Android shared-browser credential renewal**

Android renews the gateway grant after a control-role change and before renewable expiry. The viewer is recreated with the new grant, and input stays disabled until a controller grant is installed. Live reconnection remains unverified. See [ADR 0180](decisions/0180-browser-credential-renewal.md).

**Shared-browser Web credential renewal**

Web reissues its gateway grant on an observed control-role change and before a renewable grant expires. Typechecking passed. Live reconnection and multiple-tab behavior remain unverified. See [ADR 0180](decisions/0180-browser-credential-renewal.md).

**Shared-browser worker health diagnostics**

Lease and reconciliation failures now report bounded health categories without exposing identifiers or secrets. The supervisor retains fail-closed lease behavior. Live Docker verification remains open. See [ADR 0179](decisions/0179-worker-health-diagnostics.md).

**Shared-browser remote audio tracks**

The pinned Neko transport patch now combines separately signaled or streamless audio and video tracks. The patch applies cleanly and JavaScript syntax checks passed. Live audio and reconnect verification remain open. See [ADR 0178](decisions/0178-neko-remote-media-tracks.md).

**Shared-browser gateway activity**

Pending WebSocket handshakes and registered connections now jointly determine session activity. Failed handshakes no longer mark an otherwise active session idle. Socket errors are handled while authentication is pending. Live verification remains open. See [ADR 0177](decisions/0177-gateway-handshake-activity.md).

**Shared-browser egress disconnect handling**

The proxy now handles client disconnect errors during pending connections and deduplicates validated public DNS answers. Destination restrictions remain in force. The staging navigation failure remains unverified. See [ADR 0176](decisions/0176-egress-disconnect-handling.md).

**Queue playback replay**

Web queue selection and advancement now retry with a stable request ID. The API checks ownership before replay and suppresses duplicate changes and broadcasts. Temporary gateway failures also trigger the single retry. See [ADR 0175](decisions/0175-playback-request-replay.md).

**Playback request replay**

Web and Android member and guest playback commands retry a lost response once with the same request ID. Android queue selection and advancement use the same transport. The API reauthorizes and records bounded replay receipts in the playback transaction. Migration 0090 and live concurrency verification remain required. See [ADR 0175](decisions/0175-playback-request-replay.md).

**Playback command no-ops**

The API keeps the playback revision and clock unchanged for already-satisfied commands after authorization and revision checks. Source loads and active seeks still write a new revision. See [ADR 0174](decisions/0174-playback-command-no-ops.md).

**Live room read invalidations**

Committed read advances now notify room streams and Redis without exposing reader identities or counts. The Web receipt hook coalesces refreshes and retains polling for missed events. API build and Web typecheck passed. Receipt presentation and live Redis verification remain open. See [ADR 0173](decisions/0173-room-message-read-positions.md).

**Room chat read positions**

The API stores monotonic membership read positions and exposes visible unread counts and author-only receipt counts. Web and Android advance the position when chat is focused and at the latest message. Android displays unread room counts and author receipts, refreshing on room events and polling. Migration 0089 and live verification remain required. See [ADR 0173](decisions/0173-room-message-read-positions.md).

**Android system status bar and guest covers**

The app uses the native Android status bar with standard system insets. Invited guests can view authorized room covers, and room tools use the moderator flag to expose permitted actions. Live guest access remains unverified.

**Android room tools and subtitle imports**

Android adds direct subtitle imports to library and queue management, delegated moderator controls and private room cover management. Moderator actions require migration 0087 and covers require 0088. Offline assembly, unit checks and lint passed with 0 errors, 50 warnings and 8 hints. Live provider, permission and image upload behavior remain unverified.

**Shared-browser cleanup diagnostics**

The supervisor now logs bounded cleanup stages and available Docker status codes without raw responses or credentials. Network inspection, identity checks, disconnection and removal are distinguishable. Live cleanup remains unverified. See [ADR 0172](decisions/0172-browser-cleanup-diagnostics.md).

**Room cover images**

The API supports member-only cover viewing and owner-only changes. Migration 0088 stores bounded PNG images and the private media quota includes their bytes. A standalone Web settings page prepares image uploads at `/rooms/{id}/cover`. Web workspace integration and live verification remain open. Android now provides member cover viewing and owner upload and removal in room tools. See [ADR 0171](decisions/0171-room-cover-images.md).

Room summaries now expose the cover revision, and a reusable Web image component can display it. Cover changes enter room activity history.

Guest room responses also expose the revision. The private guest cover route rechecks invitation and session access on each read.

**Room moderator permissions**

The API supports owner-assigned moderators for ordinary-member removal, bans and message deletion. Migration 0087 adds the membership flag. A Web moderation screen supports assignment and chat review at `/rooms/{id}/moderation`. API build, Web typecheck and migration consistency passed. Android now provides owner assignment, moderator member actions and paginated message review. Web workspace navigation and live authorization remain open. See [ADR 0170](decisions/0170-room-moderator-permissions.md).

Room summaries and member details now include the moderator flag for roster refresh and workspace controls.

**Stitch ideas deferred**

The owner has deferred decisions on Stitch-only ideas until the master brief is built. The [Stitch inventory](STITCH_WEB_GAPS.md) remains available for review. Overlapping master requirements continue on the main roadmap.

**Web subtitle import screens**

Separate Web pages search and explicitly import single-part subtitles into private media or room queue items. Web typechecking passed. Workspace links and live provider verification remain open. See [ADR 0169](decisions/0169-web-subtitle-import-screens.md).

**Android friends-only room joining**

Room owners can change join policy from native room settings. Enabling friends-only joining asks for confirmation because anonymous guest access ends. Invitation creation respects the loaded policy and disables anonymous guest links when required. The client validates the shared response shape. Offline assembly, unit checks and lint passed with 0 errors, 50 warnings and 8 hints. The APK installed on the Tecno. Live authorization and guest revocation remain unverified. See [ADR 0168](decisions/0168-friends-only-room-joins.md).

**Android cached session startup**

An encrypted profile cache lets existing member and guest sessions enter Home while the API revalidates the matching session cookie. A rejected session is cleared. Connection failures retain the cached shell with a retry action. Presence, call monitoring and notification workers start only after verification. Offline assembly, unit checks and lint passed with 0 errors, 50 warnings and 8 hints. The APK installed on the Tecno. Signed-in startup was not visually verified because the device was locked.

**Friends-only room joins**

API enforcement, migration 0086 and the Web settings page at `/rooms/{id}/join-settings` are in source. Owners can restrict new joins to their friends. Anonymous guest sessions are revoked when enabled. Web typechecking passed. A room workspace link and live database verification remain open. See [ADR 0168](decisions/0168-friends-only-room-joins.md).

**Shared-browser diagnostic cleanup preflight**

Browser diagnostics now require the room-deletion route before creating disposable resources. The live staging API returned 404, so the full diagnostic was not run. Syntax checks passed. See [ADR 0167](decisions/0167-browser-diagnostic-cleanup-preflight.md).

**Android host file audio**

Hosts can opt into sharing decoded local-file audio alongside video. LiveKit's audio clock requires microphone permission, requested after an explanation. The callback replaces microphone samples with file PCM and outputs silence during pauses and underruns. Audio selection follows the local player. Offline assembly, unit checks and lint passed with 0 errors, 50 warnings and 8 hints. The APK installed on the Tecno. Live audio delivery and synchronization remain unverified.

**Shared-browser capacity feedback**

The supervisor, API and Web proxy distinguish a full configured session pool from a generic outage. Authorized users see a fixed retry message. Supervisor and API builds and Web typechecking passed. Live exhaustion and cleanup remain unverified. See [ADR 0166](decisions/0166-shared-browser-capacity.md).

The supervisor now also reports a full Docker worker pool after successful cleanup of the attempted session. Live exhaustion and cleanup remain unverified.

**Android third-party room embeds**

Room members and guests can load recognized HTTPS embeds in a WebView or explicitly try an embedded player for other non-media links. Provider controls remain local and room synchronization is unavailable for embeds. Direct media and manifests retain Media3 playback. Offline assembly, unit checks and lint passed with 0 errors, 50 warnings and 8 hints. The APK installed on the Tecno. Live provider playback remains unverified.

**Restricted Web HTTP metrics**

The admin metrics page and authenticated proxy are in Web source. Instance and best-effort cluster snapshots use a validated shared contract. API build and Web typecheck passed. Live authorization, Redis and browser rendering remain unverified. See [ADR 0165](decisions/0165-web-http-metrics.md).

**Android native status bar**

The app and splash themes explicitly keep the standard Android status bar visible. No custom status bar is drawn. Offline debug assembly and lint passed with 0 errors, 50 warnings and 8 hints. The APK installed on the Tecno and the system icons were visible during startup.

**Android playback audio selection**

Room and private playback share a Media3 audio selector with automatic selection and supported alternate tracks. Adaptive formats for the same language and label stay grouped. Source changes clear the previous override. Offline assembly, 11 unit checks and lint passed with 0 errors, 50 warnings and 8 hints. The APK installed on the Tecno. Live multi-track playback remains unverified.

**Shared-browser isolated media check**

Staging Chromium decoded 16 video frames over a relay and the disposable worker resources were removed. The normal Web diagnostic stalled while loading JavaScript assets, before browser controls became available. VPS loopback asset requests were fast. Audible output, destination navigation and effective filtering remain unverified. See [ADR 0156](decisions/0156-browser-second-account-video.md).

**Android subtitle search**

Room and private playback can search OpenSubtitles through the Watch API and explicitly download a selected single-part track for local playback. The client validates the response and WebVTT before loading. Private library owners and room owners can separately confirm saving the downloaded track to the library or current queue item. The private player scrolls on smaller screens. Offline assembly, 11 unit checks and lint passed with 0 errors, 50 warnings and 8 hints. The APK installed on the Tecno. Provider configuration and live search/download remain unverified.

**Android device performance**

Device-local low-memory mode now defers discovery artwork until requested and disables off-screen chat prefetch for room and direct messages. Offline assembly, 11 unit checks and lint passed with 0 errors, 50 warnings and 8 hints. The APK installed on the Tecno. The app opened to the landing screen after reinstall, so the setting and artwork interaction remain unverified on device.

**Subtitle search**

Authenticated OpenSubtitles search, explicit single-part downloads, and authorized imports into private media and room queues are in API and Web transport source. A dedicated signing key enables bounded, account-bound tickets. API typecheck/build and Web typecheck passed. The Web interface is not connected to the new client yet. Live provider and database behavior remain unverified. See [ADR 0164](decisions/0164-subtitle-search.md).

**Android mobile room chat layout**

Phone room chat now uses the Web's bounded history height of 34% of the viewport, from 210 to 460 dp. The composer follows the history. Expanded layouts retain the full-height side panel. Offline assembly, 11 unit checks and lint passed with 0 errors, 49 warnings and 8 hints. The debug APK was installed on the connected phone and the room and composer were inspected. Keyboard behavior remains unverified.

**Processed HLS audio, desktop account binding and cluster metrics**

The media processor now preserves up to four source audio streams as separate AAC playlists for newly processed assets. Worker validation, API authorization and Web proxy support are in source. Migration 0085 is required. Existing assets need reprocessing for alternate tracks. API, processor, worker and Web typechecks, API build and Drizzle checks passed. Live processing and playback remain unverified. See [ADR 0163](decisions/0163-multiple-hls-audio-tracks.md).

Desktop media operations now bind to the expected account and API connection. Desktop TypeScript and offline Cargo checks passed. Live account switching remains unverified. See [ADR 0162](decisions/0162-desktop-library-account-binding.md).

The admin API can aggregate HTTP metrics across replicas through Redis. API typecheck and build passed. Live Redis behavior and authorization remain unverified. See [ADR 0161](decisions/0161-cluster-http-metrics.md).

**Android discovery controls**

Discovery uses a compact search action and Web-style poster rating badges and release dates. Detail requests follow the selected title, with retry on failure. Genre browsing waits for a selection. Offline assembly, 11 unit checks and lint passed with 0 errors, 49 warnings and 8 hints. The APK installed on the Tecno, but the locked device prevented visual verification.

**Android playback source switching**

Viewers can connect to a host stream while keeping a matching local file active, then switch between the two. Only the active host stream subscribes to audio. Offline assembly, 11 unit checks and lint passed with 0 errors, 50 warnings and 8 hints. The APK installed on the Tecno. Live switching and audio remain unverified.

**Staged browser navigation validation**

The isolated Web release `shared-browser-ports-my632xcl` is active on staging and passed the local readiness check. It rejects custom HTTP and HTTPS ports before sending input. The prior Web release remains available for rollback. No API or desktop release was changed.

The disposable worker reached the HTTPS destination through the egress proxy and stopped with no labeled Docker resources remaining. Chromium page loading and automatic controller recovery remain unverified. See [ADR 0156](decisions/0156-browser-second-account-video.md) and [ADR 0160](decisions/0160-browser-navigation-ports.md).

**Android playback quality and ducking**

Voice ducking is opt-in per room and holds attenuation for 500 ms after speech. Host video publishing offers quality profiles and simulcast layers, and viewers can select a published quality. Offline assembly, 11 unit checks and lint passed with 0 errors, 50 warnings and 8 hints. The APK installed on the Tecno. Live quality switching, voice attenuation and host-stream audio remain unverified or incomplete. Host publishing still sends video only.

**Desktop subtitles and HTTP time series**

Desktop private-library and room-queue subtitle management passed TypeScript, Vite build and offline Cargo checking. See [ADR 0159](decisions/0159-desktop-queue-subtitles.md). Native interaction remains unverified. The restricted HTTP metrics response now includes five rolling one-minute intervals. API typecheck and build passed. See [ADR 0157](decisions/0157-desktop-library-subtitle-management.md) and [ADR 0158](decisions/0158-http-metrics-time-series.md).

The reference checkout was pulled with no changes at `24f23f1a`. The documented Web comparison has 16 partial rows and one missing row. It is a differences-only inventory, so those counts cannot establish a completion percentage. A planning judgment puts core Web/API source workflows at roughly 75–85% of the intended core scope. Full reference parity and cross-platform runtime readiness are lower and have no measured percentage.

**Android system bars and table games**

The app uses the standard Android window layout and system status bar. Table games now support aiming before an explicit shot, with direction and power controls and game-specific boards. Offline assembly, 11 unit checks and lint passed with 0 errors, 50 warnings and 8 hints. The debug build was installed on the Tecno and the standard status bar was visually verified on Home. Table game interaction remains unverified.

**Browser control verification and native subtitle access**

Staging received decoded WebRTC video on a second account through an SSH tunnel. Viewer restrictions, assignment, manual reconnect and revocation passed. Navigation input was acknowledged, but the captured page reported the destination unavailable. Audio, filtering, automatic reconnect and ordinary client networking remain unverified. The supervisor had no remaining workers after cleanup.

Subtitle mutations now use the shared browser-origin policy, allowing authenticated native requests without a forged Origin. API typecheck and build passed. New API metrics and shared invite limits passed source checks, as did desktop social feedback. These source changes have not been deployed. See [ADR 0153](decisions/0153-api-http-metrics.md), [ADR 0154](decisions/0154-shared-invite-limits.md), [ADR 0155](decisions/0155-desktop-social-toasts.md) and [ADR 0156](decisions/0156-browser-second-account-video.md).

**Android screen-share preview**

After Android projection consent, Watch renders the captured screen or app locally. Publication requires a separate confirmation and is disabled until a video frame arrives. Cancel, timeout, projection stop and call cleanup release the capture. Offline assembly, 11 unit checks and lint passed with 0 errors, 50 warnings and 9 hints. Projection consent, rendering, audio and remote delivery remain unverified on a device.

**Android player selectors**

Playback speed is available in the player toolbar when space permits and in settings. Native playback uses Web speed choices, while YouTube reports supported rates through the player bridge. Quality and audio-track settings use compact menus. Offline assembly, 11 unit checks and lint passed with 0 errors, 50 warnings and 9 hints. Device interaction remains unverified.

**Android catalog controls**

Catalog search now uses a leading search icon and inline placeholder. Category controls wrap to the available width like Web. The bundled activity and room-tool artwork was compared with the current Web assets and already matches. Offline debug assembly and lint passed with 0 errors, 50 warnings and 9 hints. Device inspection remains pending.

**Android playback display**

Removed the raw sync-status badge from the player. Drift correction continues without exposing internal state in the interface. Offline debug assembly, 11 Kotlin unit checks and lint passed with 0 errors, 50 warnings and 9 hints. The device was disconnected for this final cleanup.

**Mobile room height**

The mobile room empty player now sizes to its contents. The stacked conversation panel uses the dynamic viewport height and reserves space for the existing dock and safe area, with scrolling confined to message history. Chromium layout was inspected at 320×568, 440×956, 768×1024 and 860×400 using a representative local layout. Real-device keyboard behavior remains unverified.

**Desktop room sharing and shared write limits**

Desktop owners can add private MP4/WebM library videos to the room queue. Native requests use the configured public Web URL for playback links. API and desktop TypeScript checks, API compilation and offline Rust checking passed. Attachment uploads, profile photo saves and watch-history recording now use Redis-backed limits when configured. API checks passed.

A staging browser navigation frame showed example.org after a second attempt. The first attempt showed a destination-unavailable page. The cause is unconfirmed. See [ADR 0150](decisions/0150-desktop-room-library-sharing.md), [ADR 0151](decisions/0151-shared-upload-and-history-limits.md) and [ADR 0152](decisions/0152-browser-navigation-diagnostic.md).

**Android room browsing and system status bar**

Android uses the visible system status bar with Android-reported cutout insets. YouTube discovery loads the live feed with a curated fallback, and search, playlist and link imports have separate views. Room queue imports use selectable tabs. The room panel fills the available narrow-screen height, queue previews show YouTube thumbnails, and membership changes refresh the roster. Foreground notifications use the message event stream and periodic notification refresh for other kinds.

Offline debug assembly, 11 Kotlin unit checks and lint passed with 0 errors, 50 warnings and 9 hints. The latest APK installed on the Tecno device, where the default status bar was visible. Discovery pagination and the full-height chat panel were inspected on an earlier build in the same session. Live multi-user media, notification delivery and provider-dependent behavior remain unverified.

**Administrative audit history and desktop room picks**

Web administration now provides a restricted, paginated view of five existing audit sources. Migration 0084 adds chronological indexes. API and Web typechecks, API compilation and Drizzle consistency passed. Desktop room owners can publish and reorder picks, and members can suggest them to the queue. Desktop TypeScript and offline Rust checks passed. Runtime verification remains open. See [ADR 0148](decisions/0148-administrative-audit-history.md) and [ADR 0149](decisions/0149-desktop-room-media-picks.md).

**Browser controller verification and desktop room media**

Two disposable staging accounts passed invitation, controller assignment and revocation, member removal and gateway denial. Desktop source now plays room-shared private videos and saved subtitles with native capabilities. TypeScript and offline Rust checks passed. Live desktop playback and second-client input remain unverified. See [ADR 0146](decisions/0146-shared-browser-controller-smoke.md) and [ADR 0147](decisions/0147-desktop-room-private-playback.md).

**Shared media upload limits**

Upload creation, parts, completion and shared subtitle creation use Redis-backed limits when configured. Cancellation and deletion remain locally available. API typechecking and compilation passed. Cross-replica and outage behavior remain unverified. See [ADR 0145](decisions/0145-shared-media-upload-limits.md).

**Web shared-browser controls verified on staging**

The deployed room UI started, joined and stopped a browser session in headless Chromium. Video decoded over a UDP TURN relay at 1280 pixels wide. The check used a loopback SSH tunnel for HTTPS asset loading. Audio, filtering and two-account control remain unverified. See [ADR 0144](decisions/0144-web-room-browser-playback.md).

**Shared social search and desktop title colors**

Friend requests and username, room-message and direct-message searches use shared limits when Redis is configured. API typechecking and compilation passed. Desktop room title color display and owner controls are implemented with shared contract validation. Desktop TypeScript and offline Rust checks passed. Runtime verification remains open. See [ADR 0142](decisions/0142-shared-social-search-limits.md) and [ADR 0143](decisions/0143-desktop-room-title-colors.md).

**Shared room media limits**

Room call tokens, local-playback stream tokens and call-state reads use Redis-backed limits when configured. Membership is checked before limiting and rechecked inside token transactions. API typecheck and build passed. LiveKit and Redis runtime behavior remain unverified. See [ADR 0141](decisions/0141-shared-room-media-limits.md).

**Shared chat rate limits**

Room and direct-message posts, edits, deletions, reactions and typing now use Redis-backed limits when configured. API typecheck and build passed. Redis runtime behavior remains unverified. See [ADR 0140](decisions/0140-shared-chat-limits.md).

**Android startup, tabs and system bars**

Signed-in and guest sessions route directly to Home after session validation. Account-scoped memory caches retain list data and message threads during tab changes, and saved state preserves filters and scroll positions. Discovery pagination now follows the result grid. The visible system status bar uses a Watch-colored background and Android-reported cutout insets. Secure cookie writes complete before authentication returns.

Account export downloads now validate the bounded version 7 response against the shared contract. Offline debug assembly and lint passed with 0 errors, 49 warnings and 9 hints. The unit-test task was `NO-SOURCE`. On the connected Tecno, a guest restart returned to Home and discovery pagination and scroll restoration were inspected. Export delivery, fresh sign-in persistence and other cutout configurations remain unverified.

**Shared-browser external media**

The Web-only staging release now reports missing WebRTC support and gives network recovery guidance. Public signaling returned 101 and session cleanup passed. An isolated Brave/Chromium probe using the Web adapter received a UDP TURN relay and decoded 1280-pixel-wide video after activation. The in-app browser failed before deployment, and its cause remains unconfirmed. Audible output, effective filtering and external multi-user controls remain unverified. See [ADR 0139](decisions/0139-shared-browser-external-media.md).

**Web interface review**

Reviewed shared web controls and page families. Updated selection and date controls, search sizing, discovery artwork, narrow forms, home room rows, administration, and media-library and watchlist actions. Public and signed-out Chrome checks covered 320, 768 and 1280 pixels. Protected populated views still require an authorized visual pass. See [Web interface review](WEB_UI_AUDIT.md).

**Android compact controls and conversation**

Room, catalog, queue, call and tool actions now use compact icons when labels do not fit. Room and direct-message composers share an inline input surface. Message menus, the empty player, watchlist actions and invitation copy fields follow the Web patterns. Activity options use a menu, and newly discovered activities open only from the player. Room details render while supplementary requests load.

Offline debug assembly and lint passed with 0 errors, 49 warnings and 9 hints. The unit-test task was `NO-SOURCE`. The APK was installed on the connected device and the room composer and icon layout were inspected. Live multi-user calls, playback and provider behavior remain unverified.

**Web room request audit**

Activities now open from the stage toolbar, copy controls stay beside invitation values, and the offline logo is inline. The player uses native quality and audio menus, with updated search and narrow-screen layout. The Web typecheck and standalone Chrome layout checks passed. The local IPTV endpoint returned 4,336 saved channels. Authenticated multi-user playback and Internet Archive resolution remain unverified. See [the request audit](WEB_REQUEST_AUDIT.md).

**Shared-browser administration health**

Restricted Web administration reports the supervisor runtime preflight, including Docker CPU capacity and trusted service health. Supervisor and API typechecks and builds passed. Web typecheck passed. Live mTLS and runtime behavior remain unverified. See [ADR 0138](decisions/0138-admin-shared-browser-health.md).

**Web invitations and activity controls**

Opening Invite requests a link with the default settings when no usable link is held on the device. Link and code have adjacent copy controls, also used for custom member links. Revocation keeps link metadata in place and shows confirmation below it. Activity options match the stage toolbar height. A newly detected activity can switch from the player, while an open call, browser or sharing guide stays selected. Catalog sizing and player search alignment were adjusted. The settings selector scrolls its options into view. The final Web typecheck and an earlier isolated production build passed. Live browser verification remains pending.

**Shared-browser access limits**

Join credentials and controller assignments have separate shared per-account limits. Controller revocation and session stop remain available independently. API typecheck and build passed. Redis outage and cross-replica behavior remain unverified. See [ADR 0136](decisions/0136-shared-browser-credential-limits.md).

**Shared-browser CPU preflight**

The supervisor checks Docker CPU capacity before worker creation and reports an invalid worker CPU setting at startup. Supervisor typecheck and build passed. This revision has not been deployed or exercised on the VPS. See [ADR 0135](decisions/0135-shared-browser-cpu-preflight.md).

**Shared access limits**

Guest creation and upgrade, room password attempts and presence heartbeats use the shared limiter when Redis is configured. Successful password checks clear the matching bucket atomically. Short invitation redemption already uses shared limits. API typecheck and build passed. Redis expiry, outages and concurrent enforcement remain unverified. See [ADR 0134](decisions/0134-shared-guest-and-room-access-limits.md).

**Private library subtitles**

Owners can retrieve saved subtitle content through an authenticated API route. Web, desktop and Android private playback can select saved tracks. Desktop uses a revocable native capability and bounded authenticated byte ranges. Desktop TypeScript, offline Cargo and Vite builds passed. Native WebView playback remains unverified. See [ADR 0137](decisions/0137-desktop-private-library-playback.md). API and Web typechecks and the API build passed. The offline Android debug build and lint passed with zero errors and 49 warnings. Browser and physical-device playback remain unverified. See [ADR 0133](decisions/0133-private-library-subtitle-content.md).

**Android room browsing and local filenames**

The room player uses a compact browse header while chat remains in the room layout. The catalog identifies active activities. Local video requests include a validated filename when available, and matching-file playback displays the shared name. The filename requires the corresponding API changes. Offline debug assembly and the unit-test task completed, with no unit-test sources. Lint for this revision is still running. Physical verification remains pending.

**Web player browsing layout:** IPTV and YouTube use a shared header with search beside the title when space permits. IPTV pagination and source notes sit below the responsive channel grid. Artwork is contained within each card, and the directory retains saved channels alongside refreshed entries. Playback loading, access and service errors remain inside the player surface. Search fields and stacked room panels have updated sizing. Quality and audio selectors use native menus to avoid clipping. The empty-player link field and Play button share a centered layout. Web typecheck and an isolated production build passed. Live playback and responsive browser behavior remain unverified.

**Android Web parity follow-up**

Android source now uses the Web activity artwork and responsive catalog, includes drawing erasure and queued strokes, and keeps room chat alongside the player on wide screens and below it on narrow screens. The status bar can be revealed by swiping. The room also includes an empty-player entry point, unread chat indicators, shared notification sounds, present-member filtering and invitation-code copying.

Native source adds private library playback and history, watchlist artwork, account deletion guidance, call media controls and direct-call initiation and reception. Direct calls use account event wake-ups with polling recovery. Account export requests version 7. IPTV uses the paginated Web catalog and YouTube includes curated topics and the popular feed. Physical installation and multi-user behavior for this revision remain unverified while the device is disconnected.

The offline Gradle debug build and lint passed. Lint reported zero errors and 49 warnings. The unit-test task had no test sources.

**Web invitation and media discovery:** New invitations copy the private code by default. The join page accepts codes and invitation links, including legacy links. Existing rooms issue short codes when creating a new invitation. Web IPTV discovery includes a saved 4,336-entry directory from public IPTV-org playlists, category filtering, pagination and background refresh. URLs with credential-like query parameters are excluded. YouTube offers 32 curated channel-feed entries without an API key. Popular videos and remote search still require the YouTube Data API. Stacked chat sizing and toolbar heights were adjusted. Web and desktop typechecks passed. Live playback, clipboard permissions and responsive visuals remain unverified.

**Direct calls**

The API provides a one-to-one call lifecycle, short-lived LiveKit grants and missed-call notifications. Web transport, a LiveKit media adapter, call-state orchestration and opt-in missed-call notification transport are in source. Call changes wake the Web controller through the authenticated event stream, with polling as a fallback. Rejoining leaves the camera off. Web typecheck passed. The Web download validates version 7 exports, including calls and missed-call notifications. Web call controls, incoming-call presentation and missed-call notifications are integrated in source. Browser media behavior remains unverified. Android call controls and missed-call presentation are in source. Desktop source now includes incoming and outgoing calls, media controls and missed-call notifications. Web and desktop share call-state coordination. Desktop uses polling without a native call-event relay. Desktop TypeScript, offline Cargo check and Vite build passed. Live media remains unverified. Migration 0082 is required. API typecheck, build and Drizzle consistency passed. Provider and database behavior remain unverified. See [ADR 0132](decisions/0132-direct-calls.md).

**Web media browsing and responsive layout:** IPTV discovery now queries a cached server-side catalog with category filters, search, pagination and optional channel artwork. Player browsing uses the viewing area. YouTube discovery offers retry and retains its provider configuration requirement. Stacked chat and fullscreen action sizing were adjusted. Web typecheck passed. Live catalog and visual behavior remain unverified.

**Discovery request limits:** Per-user and global discovery limits use Redis when configured. API typecheck and build passed. Multi-instance behavior remains unverified. See [ADR 0131](decisions/0131-shared-auth-rate-limits.md).

**Account deletion:** Explicit deletion and guest clearing require transfer of all owned rooms first. The API returns a structured 409 before destructive writes. Automatic guest expiry retains its separate handoff behavior. API typecheck and build passed. Database concurrency and client guidance remain unverified. See [ADR 0044](decisions/0044-account-deletion.md).

**Room activities and everyday navigation:** The web room stage retains pending drawing strokes while saving, provides a stroke eraser, and opens new activities for other room members. Competitive games show a lobby preview and start after another player joins. Shared link displays the same HTTPS page address for each member in a sandboxed frame, subject to the site's embedding policy. Interaction inside the page is independent.

The player shows a centered empty state with link entry, file and media actions, and an invite action. After a local unload it also offers a way to resume the room video. Rooms and discovery reuse a short-lived in-memory cache while refreshing. Watchlist catalog cards load poster artwork when discovery is available. Room chat shows an unread badge outside the focused chat. Notification sounds cover chat, direct messages and unread notifications, with a shared sound toggle in chat options. Browsers may require a user gesture before audio can play.

New invite links use a 12-character, 72-bit random fragment with shared redemption limits when Redis is configured. Existing 128-bit and 256-bit links remain valid. Web, desktop and Android link readers accept the formats. Guest names and usernames use two words, with database uniqueness checked during creation. The invite page prioritizes guest accounts. Web, API and Desktop TypeScript checks and Rust formatting passed. Interactive multi-user and browser behavior remain unverified.

**Shared authentication limits:** Login, registration, verification, password reset, email changes and account settings use Redis when configured. Redis failure returns 503 before protected operations. Guest, room, invitation and presence limits remain process-local. API typecheck and build passed. Shared-browser start and status limits also use Redis when configured. Redis runtime behavior remains unverified. See [ADR 0131](decisions/0131-shared-auth-rate-limits.md).

**Realtime delivery:** Room and direct-message event relays use Redis when configured. Remote delivery rechecks access. Room streams close on relay failure and retry without reporting lost membership. Room reconciliation runs in staggered batches. Direct-message polling recovers missed wake-ups. API typecheck and build passed. Multi-instance runtime behavior remains unverified. See [ADR 0130](decisions/0130-redis-realtime-events.md).

**Android network recovery (2026-12-27)**

The header and connection screen now observe the default Android network. Home retries when connectivity returns and offers a manual retry when the API is unavailable. The fixed server address is no longer mentioned as an editable setting. Offline assembly and lint passed with zero errors and 63 warnings. Unit tests were NO-SOURCE. The APK installed on the physical device and the header reported Cellular after launch.

**Shared-browser supervisor staging release:** The active supervisor archive SHA-256 is `d816a117cf6f146b9127ec859c548540ba1d7dbac607771dcbf5e7858f566b1c`. Managed uBlock Origin Lite controls are locked in policy. Private worker start/stop and public WebSocket 101 passed, with no session resources left. The previous release is retained for rollback. Audible output and effective filtering remain unverified. Display presets still require migration 0080 and a coordinated API/Web release.

**YouTube provider quotas:** Search, playlist and eligibility counters use Redis when configured, with bounded local fallback. Configured Redis failures return 503 before provider requests. API typecheck and build passed. Multi-replica Redis behavior remains unverified. The popular feed retains its per-process cache. See [ADR 0129](decisions/0129-youtube-shared-quotas.md).

**Local room preview:** Two guests appeared in People and typed mention suggestions. Fullscreen entered and exited with chat shown and hidden. A shared local filename and matching fingerprint were confirmed through the API. YouTube discovery and search returned thumbnail cards. A selected result was imported and removed, and local video playback started. The Web production build passed and was restarted on port 3400. Web and API typechecks passed. Local clips now stop the shared clock at the end and replay from the start. The production preview showed the corresponding playback events. Full multi-device playback remains unverified. The preview browser could not load the YouTube player API, so embedded playback remains unverified.

**Shared viewer positions:** API source now uses Redis when configured, with atomic revision checks, 15-second expiry and a 50-viewer cap. Without Redis it uses a bounded process-local store. Configured Redis failures return 503. API typecheck and build passed. Multi-replica runtime behavior remains unverified. See [ADR 0128](decisions/0128-redis-viewer-playheads.md).

**YouTube responses:** Search, playlist and eligibility requests share bounded JSON parsing and release unused provider response bodies. API typecheck and build passed. Live provider behavior remains unverified.

**Android screen audio and device playback (2026-12-27)**

Added opt-in device audio to screen sharing through the LiveKit microphone mixer on Android 10 and later. Muting the microphone stops the mix. The landing page now follows the Web artwork and feature layout. Offline assembly and lint passed with zero errors, 64 warnings and 8 hints. Unit tests were NO-SOURCE. On the physical device, room creation, local-file queueing, playback and PiP worked. The VPS rejected temporary-room creation and returned 404 for room deletion, leaving the private room named Android device verification on the server. Live audio and multi-user behavior remain unverified.

**Shared-browser egress classification:** The deployed proxy reports DNS and policy failures separately without destinations. Public CONNECT returned 200, loopback and unresolved destinations returned 403, and the aggregate report recorded both categories.

**Web room refinements:** Background chat sounds are in chat options, image attachments reveal together with a timeout, and the shared piano offers audio activation and octave selection on narrow stages. Web typechecking covers the room UI. Audio, touch, and browser layout remain unverified.

**Web Push device receipts:** The API records accepted device IDs and fences claim updates. Retries skip recorded devices and recheck active subscriptions. Migration 0081 is generated. API typecheck and Drizzle consistency passed. A crash before receipt persistence can still duplicate a push; live delivery remains unverified.

**Web Push subscription retention:** The API now removes subscriptions only for 404 or 410 responses. Authentication and request errors retain subscriptions for bounded retries. API typecheck passed. Live delivery remains unverified.

**Android fixed VPS and device smoke (2026-12-27)**

Android now uses the fixed Watch VPS API and Web origins. Server editing and saved overrides are removed. Local files can be named, queued and matched on each device. Offline debug assembly and lint passed with zero lint errors. Unit tests were NO-SOURCE. The debug APK installed on the connected physical device. The app opened, Rooms rendered and Connection status reported Health Ready (ok). Multi-user playback, calls, screen sharing, PiP and visual parity remain unverified.

**Shared-browser input and egress diagnostics:** Staging Chromium connected over TURN, reached the requested address and sent pointer, wheel and button packets. Visual pointer effects and filtering remain unverified. Stop returned 200 and guest cleanup 204. The aggregate egress failure counters are deployed; the proxy was healthy, public CONNECT returned 200 and loopback returned 403.

## Web room conversation and controls

The People tab lists room members with those currently here first and shows presence status when available. It reports when live presence is unavailable. The chat mention picker uses the membership list, and the dedicated @ button was removed. Room presence refreshes after successful heartbeats. Membership refreshes when opening Chat or People. The conversation panel fills the available viewport height. Room fullscreen starts with chat hidden and has separate chat visibility and exit controls. Room guide replay is in Settings under Help, and background chat sounds are in chat options.

The player’s YouTube browser supports discovery, search, video links, playlist browsing, and multi-selection for the queue. Link imports are available there as well. Web confirmation prompts, color inputs, and screening date and time inputs now use themed controls. Queue playlist results now include thumbnails, and queue result selection, player settings, speed controls, and room cards have updated spacing and styling. Web and desktop TypeScript checks passed. After applying migrations 0078–0081 to the local preview database and correcting the social origin guard, a guest created a local room. Browser inspection confirmed the guest in People, typed mention suggestions, and a populated in-player YouTube discovery feed. Multi-member playback, fullscreen behavior and provider playback remain unverified.

**Shared-browser address input pacing:** Web now waits 500 ms for Chromium address-bar focus and spaces subsequent characters by 20 ms. Web typecheck passed. The staging release displayed the requested Example Domain page in remote video; session stop and guest cleanup passed.

**Shared-browser cleanup recovery:** The supervisor now checks the managed worker name when a stored container ID no longer exists. Existing identity and label checks remain in place. Supervisor typecheck and build passed. This fix is local and runtime recovery remains unverified.

**Shared-browser Web connection deadline deployed:** The active staging Web release is `/opt/watch-web-releases/shared-browser-connection-VAFNlc9e`. Web readiness returned 204 and Web, API, Nginx and supervisor were active. The 30-second deadline and reconnect path are deployed; stalled-connection recovery and effective filtering remain unverified live.

**Android YouTube browsing and import (2026-12-27)**

Catalog search now opens YouTube results for source review. Queue search and paginated playlists support multi-selection and one revision-checked import. Responses and query bounds are validated. PiP eligibility also updates when room loading or errors change. Offline assembly and lint passed. Unit tests were `NO-SOURCE`; live provider and device interaction remain unverified.

## YouTube player discovery

The media catalog opens YouTube browsing inside the player. Owners can choose from a shuffled popular-video feed, search, or paste a YouTube link. Selecting a video loads it through room playback. The API caches the popular feed for ten minutes and filters videos marked non-embeddable or made for kids. Provider access and live playback require a configured YouTube API key and remain unverified locally.


**Catalog artwork:** Web and desktop use 18 individual illustrated activity banners and two room-tool banners in a consistent flat style. IPTV uses the supplied SVG. Brand artwork remains unchanged. Desktop typecheck passed. Visual layout in running clients remains unverified. The new PNG assets occupy approximately 25 MB per client.

**Shared-browser connection timeout:** The Web adapter reports a failed connection after 30 seconds without a WebRTC peer, and can recover if the peer subsequently connects. Web typecheck passed. A staging filtering check was inconclusive because a remote click did not produce a visible result; a retry did not reach video within 25 seconds. Both sessions stopped and guest cleanup returned 204.

**Shared-browser supervisor operations:** Startup failures now log an allowlisted stage and optional numeric Docker status. Reconciliation skips terminal records and prunes token-free, worker-free terminal records after 24 hours. Supervisor typecheck and build passed. The new behavior is local and awaits staging verification.

**Android public video directories (2026-12-27)**

Owners can browse Internet Archive feature films and IPTV-org public HLS channels from the media catalog. Film search and pagination, channel filtering and source review feed the existing queue form. Directory requests use a separate cookieless client with cancellation, timeouts and bounded streaming parsing. Offline `assembleDebug` and `lintDebug` passed with no lint errors. Unit tests were `NO-SOURCE`. Live directory responses and playback remain unverified on a device.

**Private room media queue safety:** Removing the currently loaded private upload now returns a conflict until the room switches sources. Direct loading of private room-media URLs is rejected so shares remain tied to the queue. API typecheck passed. Live authorization and playback remain unverified.

## Web player layout

The player shows the shared title in the empty video surface while a member chooses a matching file. Catch-up, sync status and viewer position sharing now live in player settings. Room leave guidance lives in room options. Media actions remain below the player. Web typecheck passed for the layout changes before the final title visibility adjustment. Browser interaction remains unverified.

## Web interface refinements

Source now includes room mention suggestions from live member IDs, separate player and room fullscreen controls, local filename as the editable room title and a direct matching-file action, themed select controls, and a consolidated queue import interface. YouTube search shows thumbnails and channel names and is available from the media catalog. TMDB attribution moved to Terms. Web production build and API typecheck passed. Browser interaction and provider requests remain unverified because the local browser session was signed out.

**Android browser display preset (2026-12-27)**

Room owners can start the shared browser with the server default or the 540p low-bandwidth preset offered by Web. The optional preset is serialized using the API wire values. Offline `assembleDebug` and `lintDebug` passed. Unit tests were `NO-SOURCE`. Server enforcement and device behavior remain unverified.

**Desktop media directories:** Internet Archive and IPTV directory browsing now uses shared client code with Web and fills the desktop source form. Web and desktop typechecks passed. Tauri CORS, provider availability and playback remain unverified.

**Android shared-browser navigation (2026-12-27)**

Native controller controls send back, forward, refresh and validated HTTP(S) addresses through the Neko input channel. Address entry rejects credentials and control characters, and stops when control is lost. Stop and controller assignment responses are checked against the active session. Offline `assembleDebug` and `lintDebug` passed. `testDebugUnitTest` was `NO-SOURCE`. Remote navigation and device behavior remain unverified.

**Desktop shared piano:** The activity now presents a keyboard with pointer, drag and keyboard interaction and layered tones. Desktop typecheck passed. Audio, keyboard interaction and multiplayer timing remain unverified in Tauri. Notes are queued for sending with a bounded buffer and a refresh before retry. Rapid multiplayer input remains unverified.

**Shared-browser display presets:** The room owner can select a low-bandwidth display or the server default. The API persists the requested preset and the supervisor enforces its configured maximum. Migration 0080 and a coordinated supervisor/API/Web release are required. Typechecks, supervisor build and Drizzle consistency passed. The new preset has not been exercised on staging.

**Android shared browser lifecycle:** Status reads cannot overwrite newer browser actions. Polling follows the foreground lifecycle and disconnects on background or access loss. The Neko viewer exposes local audio mute and unmute controls. Offline assembly and lint passed. The unit-test task was `NO-SOURCE`. Gateway, audio and lifecycle behavior remain unverified on a device.

**Shared-browser Chromium smoke:** The staging Web timeout release reached 1280×720 video with one audio track. A repeat smoke captured the requested Example Domain page in the remote video. The audio control was already unmuted. Session stop returned 200 and guest cleanup returned 204. Audible output and filtering remain unverified. One earlier interrupted attempt returned 503 during guest cleanup; inspection found no remaining smoke room or managed worker.

**Web catalog and drawing work in progress:** Searchable Internet Archive and IPTV directories feed the existing media link form. Archive metadata returned results locally. IPTV requests timed out in this environment. Browser access, individual streams, and CORS remain unverified. Drawing handles single-point marks and compresses long gestures. Web typecheck passed.

**Android word and drawing games:** The word game has a letter keyboard and whole-word submission. Drawing supports brush width, bounded strokes and permission-aware undo and clear controls. Party voting excludes the current player and displays submitted answers and scores. Offline assembly and lint passed. The unit-test task was `NO-SOURCE`. Multiplayer and touch behavior remain unverified.

**Web DASH track selection:** Room and invited-guest players expose available video quality and audio tracks from the loaded Shaka player. Automatic quality remains available. Web typecheck passed. Live switching remains unverified.

**Android shared piano:** The activity presents a touch and slide keyboard across the supported pitch range, with octave selection on narrow screens. Local tones can overlap and shared notes are sent in a bounded, revision-aware queue. Offline assembly and lint passed with no errors. The unit-test task was `NO-SOURCE`. Audio output and multiplayer timing remain unverified on devices.

**Web room and messaging refresh:** Room options now holds guide replay. Compact stage controls, sidebar tabs, content-sized People rows, inline chat sound and timestamp actions, room and DM emoji and delivery controls, grouped image loading, camera warning expiry and stale microphone cleanup are implemented. Shared piano supports sliding input, strike feedback and layered tones. Shared YouTube playback resets queue items and retries a visible stall once. Web and desktop TypeScript checks emitted no diagnostics. Browser, mobile, permissions, network playback and multiplayer behavior remain unverified.

**Android PiP bounds:** The Media3 video stage supplies its visible window bounds to Android's picture-in-picture transition and enables seamless resizing on supported versions. Offline debug assembly and lint passed. The unit-test task was `NO-SOURCE`. Transition behavior remains unverified on hardware.

**Shared-browser status release:** Staging now uses a nonlocking membership-and-session status read, a per-account status limit and persistent Web availability errors. API readiness and Web readiness passed after activation. The isolated releases retain rollback configuration. Full browser verification is in progress.

**Android YouTube synchronization and dependency locks:** The IFrame player periodically corrects drift, suppresses callbacks caused by synchronization, and releases its bridge on disposal. Navigation outside the embedded player is restricted. Gradle now records resolved debug and settings dependencies in lockfiles. Offline debug assembly and lint passed with 0 errors and 64 warnings. The unit-test task was `NO-SOURCE`. Provider behavior and device playback remain unverified.

**Android DASH and media credentials:** Media3 now includes its pinned DASH extension. Media requests send Watch cookies only to the configured API origin's protected room-media routes and reject redirects. Offline debug assembly and lint passed with 0 errors and 66 warnings. The unit-test task was `NO-SOURCE`. DASH playback and protected media access remain unverified on a device.

**Shared-browser HTTP compatibility:** Session start now generates a cryptographically random UUID on raw HTTP IP origins. Web typecheck passed. A cached staging UI check still showed Check again before starting; the exact status-request failure remains unknown. The session and guest were cleaned up.

**Android activity boards:** Chess now orients to the viewer, labels squares and limits selection to the current player's pieces. Card tables show colored faces, player counts, community or discard cards, and permitted actions. Offline debug assembly and lint passed with 0 errors and 65 warnings. The unit-test task was `NO-SOURCE`. Multiplayer and device appearance remain unverified.

**Web DASH playback:** Room and invited-guest players now load `.mpd` sources through a lazy Shaka adapter. Web typecheck and production build passed. Live synchronized DASH playback, codecs and cross-origin access remain unverified. The shared-browser Web release and Nginx compression are recorded in the staging handoff.

**Android invited-guest playback:** Invited guests can use play, pause, seek and speed controls when the room grants permission. Commands use the current playback revision, and revoked access stops local playback. Offline debug assembly and lint passed with 0 errors and 65 warnings. The unit-test task was `NO-SOURCE`. Live authorization, synchronization and device behavior remain unverified.

**Android foreground lifecycle:** Room presence leases now stop when the room leaves the foreground and are released best effort. Player playheads exclude live or unseekable Media3 sources. Room playback and call scopes are canceled on release. Offline assembly and lint passed with 0 errors and 65 warnings. The unit-test task was `NO-SOURCE`. Lifecycle and PiP behavior remain unverified on a device.

**Android catalog artwork and activity entry:** The room catalog uses bundled artwork from the supplied Web catalog, with Hugeicons fallbacks. It links directly to call media and the shared browser. Selecting an activity opens or joins it when appropriate, with manual controls available after a failed request. Offline assembly and lint passed with 0 errors and 65 warnings. The unit-test task was `NO-SOURCE`. Device appearance and multiplayer entry remain unverified.

**Android queue-list import and protected media changes:** Owners can preview pasted links or load a user-selected HTTPS text list before a revision-checked queue import. The isolated client omits Watch credentials, rejects redirects and bounds response size and time. Library subtitle changes now use the configured allowlisted Web origin. Protected media changes require that origin to be configured when the debug emulator default does not apply. Offline assembly and lint passed with 0 errors and 65 warnings. The unit-test task was `NO-SOURCE`. Network and device behavior remain unverified. See [ADR 0125](decisions/0125-remote-queue-url-lists.md).

**Android room title colors:** Room headers display the owner-selected color with a contrast adjustment. Owners can edit RGB or hex values and restore the default. Foreground refresh picks up changes from other clients. Offline assembly and lint passed with 0 errors and 65 warnings. The unit-test task was `NO-SOURCE`. Live updates and device appearance remain unverified. See [ADR 0123](decisions/0123-room-title-colors.md).

**Activity entry:** Web and desktop create or join the selected activity automatically. Multiplayer starts after a short join window once at least two players are present. Activity management moves to the toolbar. The supplied Peacock, Tubi and Max artwork is used in both catalogs. Live multiplayer and visual verification remain open.

**Android viewer playheads and playback selection:** The player supports opt-in, foreground-scoped playhead reporting and viewing with revision validation and best-effort cleanup. Queue selection now uses the playback revision and starts the selected source when available on the device. YouTube embeds require an allowed eligibility response, with retry for unavailable checks. Guest checks run on video changes or explicit retry. Offline debug assembly and lint passed with 0 errors and 65 warnings. The unit-test task was `NO-SOURCE`. Live playback and multi-user behavior remain unverified. See [ADR 0122](decisions/0122-room-viewer-playheads.md).

**Remote queue lists:** Web can load a bounded HTTPS text list into the existing import preview. Import still requires confirmation and owner authorization. Web typecheck and production build passed. Cross-origin behavior remains unverified. See [ADR 0125](decisions/0125-remote-queue-url-lists.md).

**Shared-browser request ordering:** Web source now prevents stale status reads from overriding session actions. The VPS smoke confirmed start, signaling and stop. Headless media and navigation remain unverified. See [ADR 0124](decisions/0124-shared-browser-request-ordering.md).

**Room activity presentation:** Web and desktop catalogs use the supplied artwork where available. Desktop opens activities in the player area. Web now has dedicated chess, card, table, word, party and piano controls, with drawing brush controls. Live multiplayer and visual behavior remain unverified.

**Room title colors:** Web/API source supports owner-managed hex colors and readable header text. API/Web typechecks and builds and Drizzle consistency passed. Migration 0079 and live verification remain pending. See [ADR 0123](decisions/0123-room-title-colors.md).

**Android room contract corrections:** Room details now decode the nested member list returned by the API. Lock, capacity and password changes accept their partial responses, and password removal and whole-room chat clearing send explicit nulls. Chat clearing requires confirmation for each bounded batch. Signed-in accounts send a foreground presence heartbeat. Offline Android assembly and lint passed with 0 errors and 65 warnings. The unit-test task was `NO-SOURCE`. Live API and device behavior remain unverified.

**Viewer playheads:** Web/API source supports opt-in, revision-scoped position reports and a median group position. API/Web typechecks and production builds passed. Live multi-user verification remains pending. See [ADR 0122](decisions/0122-room-viewer-playheads.md).

**Android temporary rooms and activity stage:** Room creation can request a 24-hour temporary room, with owner promotion controls in room settings. Active games are discoverable directly in the stage. Activity polling stops offscreen and handles revoked access, chess supports promotion choices, and shared links are validated before opening. The Android sharing guide clarifies that screen sharing currently sends video only. Live behavior remains unverified. See [ADR 0121](decisions/0121-temporary-room-lifecycle.md).

Offline debug assembly and lint passed with 0 errors and 65 warnings. The unit-test task was `NO-SOURCE`.

**Temporary rooms:** Web/API source supports 24-hour rooms and owner promotion. A periodic locked teardown handles expiry. API/Web typechecks, API build, Web webpack production build and Drizzle consistency passed. Migration 0078 and live verification remain pending. See [ADR 0121](decisions/0121-temporary-room-lifecycle.md).

The latest offline Android debug assembly and lint passed with 0 errors and 65 warnings. The unit-test task was `NO-SOURCE`. Device verification remains open.

**Android room deletion:** Owner settings now require typing DELETE before requesting permanent room deletion. Only a 204 response confirms deletion. Uncertain results direct the owner to check the room list. Live deletion and external cleanup remain unverified. See [ADR 0120](decisions/0120-explicit-room-deletion.md).

**Web activity stage:** The media catalog now selects games, shared activities and streaming guides into the main room stage. The video remains mounted when switching views. Activity polling pauses while the stage is hidden. Live multiplayer and visual verification remain pending.

**Android room picks and chat tools:** Native room tools now support viewing and managing curated media picks with revision checks, and queueing or suggesting supported items. Room and direct-message composers include searchable emoji with caret-aware insertion. An opt-in device-local background chat sound uses room events and excludes initial history and the current user. Android may suspend background networking; delivery and audio remain unverified. See [ADR 0119](decisions/0119-room-media-picks.md) and [ADR 0099](decisions/0099-background-room-chat-sound.md).

**Explicit room deletion:** Web owners can confirm permanent room deletion. The API locks and authorizes the room, removes dependent records and requests external cleanup after commit. Typechecks and builds passed. Live behavior remains unverified. See [ADR 0120](decisions/0120-explicit-room-deletion.md).

**Curated room media picks:** Web owners can select and reorder up to 30 room watchlist items. Members can suggest supported links and owners can queue them. API/Web checks and builds and Drizzle consistency passed. Migration 0077 and live verification remain pending. See [ADR 0119](decisions/0119-room-media-picks.md).

**Android playback activity and private room links:** Native chat interleaves authorized playback and queue events with message history and supports older activity pages. Owners can manage private member links, and incoming links resolve through the configured Watch server after sign-in. Link ownership, timeline refresh and device navigation remain unverified at runtime. See [ADR 0117](decisions/0117-room-playback-activity-timeline.md).

Offline debug assembly and lint passed with 0 errors and 64 warnings. The unit-test task was `NO-SOURCE`. No Android device was attached.

**Private room links:** Web owners can set, rename or clear short links. The API resolves them only for current members and preserves UUID links. API/Web typechecks and builds and Drizzle consistency passed. Migration 0076 and live verification remain pending. See [ADR 0118](decisions/0118-private-room-slugs.md).

**Web catalog and guide follow-up:** Added recognizable catalog artwork, contextual nonmodal tours and an in-room guide replay button. Streaming guidance now shows the supplied tab-sharing clip after opening the provider. Activity loading distinguishes unavailable services from an empty lobby. The local database was backed up and committed migrations through 0074 were applied. The existing API on 3401 still needs a restart to serve the new routes because Windows denied terminating its process. Web typecheck passed. Live interaction remains unverified.

**Android chat playback timestamps:** Native chat can request a server-captured room playback time with a message and display authorized timestamp metadata. The account-scoped outbox preserves the request across retries. Timestamp metadata does not identify the media source, and delayed delivery can capture a later position. Live authorization and timing remain unverified. See [ADR 0116](decisions/0116-room-chat-playback-times.md).

Offline debug assembly and lint passed with 0 errors and 64 warnings. The unit-test task was `NO-SOURCE`. ADB listed no attached device.

**Room playback activity timeline:** API source records bounded, member-authorized playback and queue events. Web interleaves them with chat and preserves message sequence. API/Web typechecks and builds and Drizzle consistency passed. Migration 0075 and live verification remain pending. See [ADR 0117](decisions/0117-room-playback-activity-timeline.md).

**Android queue suggestions and screenings:** Added standalone room selection and management screens, including scheduling during room creation. Corrected the suggestion author field to match the API and validate responses against the selected room. In-room and standalone controls share the suggestion repository. Live authorization and device interaction remain unverified.

The final offline debug build and lint passed with 0 errors and 64 warnings. The unit-test task was `NO-SOURCE`.

**Room chat playback timestamps:** Web users can opt in to server-captured room playback times. Authorized batch reads, deletion cleanup and outbox preservation are implemented. API/Web typechecks and builds and Drizzle consistency passed. Migration 0074 and live verification remain pending. See [ADR 0116](decisions/0116-room-chat-playback-times.md).

**Android audio and projection lifecycle:** Calls now respond to audio-focus loss and ducking, request Bluetooth permission for explicit routing, and react to device changes. Playback LiveKit connections no longer change call routing. Host-stream listening uses media focus, and screen sharing waits for foreground-service promotion. Offline debug build and lint passed with 0 errors and 63 warnings. Unit tests remain `NO-SOURCE`; device behavior remains unverified.

**Web user, room and flag administration:** Restricted Web/API source now supports audited sign-in session revocation, platform suspension of new room joins, and revision-checked flags for new room creation and media-library upload sessions. API/Web typechecks and builds and Drizzle consistency passed. Migration 0073 and live verification remain pending. See [ADR 0115](decisions/0115-admin-users-rooms-and-flags.md).

**Web administration health and storage:** Web/API source exposes restricted service health and audited storage-limit changes. API writers and the media worker enforce the same database policy under a shared lock. Shared-browser starts are rate limited per account. API, Web and worker typechecks/builds and Drizzle consistency passed. Migration 0072 and live verification remain pending. See [ADR 0114](decisions/0114-admin-health-and-storage-limits.md).

**Web browser administration:** Web and API source now lists active shared-browser sessions and supports reasoned termination with grant revocation and durable audit records. API/Web typechecks and builds and Drizzle consistency passed. Migration 0071 and live authorization, termination and recovery verification remain pending. See [ADR 0113](decisions/0113-admin-browser-termination.md).

**Shared-browser window sizing:** The VPS showed Chromium at 945×720 on a 1280×720 desktop. The supervisor now maximizes Chromium through the Openbox application rule. The staged worker reported 1280×720 and both maximized window states; cleanup passed.

**Room media and activities:** Web and desktop source now includes a searchable catalog, official-site sharing guides, original room games and activities, and skippable Home and room tours. Owners can allow members and invited guests to play, pause, seek and change speed. YouTube offers personal Watch-only, hybrid and YouTube-only controls. Web and desktop production builds, API build, TypeScript, offline Cargo and migration consistency checks passed. Live behavior remains unverified. See [ADR 0112](decisions/0112-room-media-activities.md) for scope and limits.

**Room queue subtitles:** Web owners can upload and remove bounded plain-text SRT/VTT tracks for URL queue items. Room members can select saved tracks in the player. Media-library tracks retain their existing path. Web typecheck and production build passed. Live upload, authorization and playback remain unverified.

**Native Android parity work:** Kotlin/Compose source covers account and guest flows, rooms and screenings, chat and social features, discovery, notifications, Media3 playback, YouTube, LiveKit calls, screen sharing, and the shared-browser viewer. Platform administration remains Web-only. The room player supports saved queue subtitles, personal YouTube controls, host-stream subscription and video-only local-file publishing. The client also includes a searchable room catalog, activity controls and skippable tours. Device-level verification and screen-share audio remain open. See the [Android feature status](FEATURE_MATRIX.md#native-android-status) and [ADR 0111](decisions/0111-android-media-and-links.md).

The final offline `assembleDebug lintDebug testDebugUnitTest` run passed with 0 lint errors and 63 warnings. The unit-test task was `NO-SOURCE`. The debug APK was produced, but ADB reported no attached devices. The shared design-token check passed.

**Web shared-browser media verified on staging:** The viewer distinguishes peer connection from video playback, offers a user-gesture retry after 12 seconds without video, and disables input until video plays. The isolated Web production build passed and the VPS release was activated with rollback protection. Public Web/API health, WebSocket 101 and cleanup passed. Installed headless Chromium played 1280×720 video with an audio track, accepted the unmute action and acknowledged navigation input. The smoke used locally staged copies of the release's public static assets because the VPS connection was slow. Audible output, the resulting remote page, effective filtering remain unverified. The two-account controller revocation and member removal smoke passed.

**Web playback fallback staged:** The Web client now attempts playback on loaded metadata/data for live Neko streams that may not emit canplaythrough. The VPS Web release was built and activated with a rollback override. Public Web/API health and signaling smoke passed (WebSocket 101), with the disposable session cleaned up. Actual external-browser video, audio and controller behavior remain unverified.

**Shared-browser access:** The staging flag is enabled for all authenticated room owners and members, subject to room permissions and the single-worker limit. There is no account allowlist. The public IP is not a security boundary. Effective browser playback and filtering still require external verification.

**Native Android cleanup:** Platform administration is Web-only. Android navigation and account settings no longer expose administration. Hugeicons Compose 1.5 is already pinned and used for Android interface icons. Native runtime and visual parity remain unverified. See [ADR 0110](decisions/0110-native-kotlin-compose-android.md).

**Supervisor readiness staged:** The VPS now runs the extension-manifest readiness guard. The authenticated private worker smoke passed, including stopped state and absence of session-labeled Docker resources. Public access remains disabled. Effective filtering and authorized gateway/media verification remain open.

**Desktop room chat clearing:** Desktop now includes owner-confirmed bulk clearing through the typed Tauri command. Desktop TypeScript and offline locked Cargo checks passed. Native runtime verification remains open.

**Room chat clearing:** Web/API source supports owner-confirmed deletion by author or for the entire room in batches of 500. Authorization and persistence runtime checks remain open. The supervisor now checks required extension manifests before accepting a worker; live Docker exec compatibility remains unverified. See ADR 0108 and 0109.

**Private browser diagnostics:** On the VPS, a disposable worker ran under runsc with a read-only root, no published ports and one network. Proxy public access returned 200, loopback returned 403, and direct public access failed. Gateway rejection checks returned the expected statuses. A subsequent lookup as UID 1000 found both required extension manifests. The earlier root lookup could not access the private profile. Effective filtering remains unverified. Public access stays disabled.

**Supervisor staging:** The reviewed supervisor release with mounted-policy verification was staged on the VPS using the rollback script. Public shared-browser access remains disabled. An authenticated private worker start and stop returned HTTP 200. Public end-to-end, media and filtering gates still require verification.

**Chat emoji and device performance:** Web and desktop room and direct-message composers include searchable emoji insertion. Web offers a device-local low-memory mode that reduces chat overscan and defers discovery artwork. Interactive behavior remains unverified. Shared-browser workers now verify mounted policy contents in source; VPS runtime verification remains open. Platform administration remains Web-only. See ADR 0106 and 0107.

**Chat links:** Web and desktop source renders explicit HTTPS links in room and direct messages without remote previews. Interactive opening remains unverified. See [ADR 0105](decisions/0105-chat-https-links.md).

**YouTube browsing and subtitle URLs:** Web/API and desktop source supports owner playlist browsing, keyword search and local HTTPS subtitle URLs. Provider credentials, browser CORS and interactive playback remain unverified. See [ADR 0102](decisions/0102-youtube-playlist-browsing.md), [ADR 0103](decisions/0103-youtube-keyword-search.md) and [ADR 0104](decisions/0104-local-subtitle-urls.md).

**Pasted queue import:** API, Web and desktop source supports owner-reviewed batches of up to 20 external video links with revision and capacity checks. Runtime behavior remains unverified. See [ADR 0101](decisions/0101-pasted-queue-import.md).

**Help and diagnostics:** Public Web help and connection pages and desktop account sections are in source. Web and desktop production builds passed. The redesigned Web navigation still needs a Help entry. Runtime rendering remains unverified. See [ADR 0100](decisions/0100-help-and-connection-diagnostics.md).

**Local catch-up and chat sounds:** Web and desktop source includes local player catch-up and opt-in background room chat tones. Production builds and typechecks passed before the final shared-player guard adjustment. Browser and native audio and seeking remain unverified. See [ADR 0098](decisions/0098-local-playback-catch-up.md) and [ADR 0099](decisions/0099-background-room-chat-sound.md).

**Active invitation details:** Web/API and desktop source show whether an active link permits guest viewing. Older API responses fall back to an unknown setting. Native and live authorization behavior remain unverified. See [ADR 0097](decisions/0097-active-invite-guest-details.md).

**Desktop room details:** Source adds configurable invitation expiry and use limits, owner-only queue reordering with revision conflict recovery, and a room picker for screenings. TypeScript, Vite production build and offline locked Cargo check passed. Native behavior remains unverified. See [ADR 0096](decisions/0096-desktop-guest-and-queue-parity.md).

**Desktop guest access and queue:** Source supports temporary guest accounts, invite-only viewing and promotion, guest-enabled links, upgrade and clear flows, and owner selection of queue items. Native behavior remains unverified. Platform administration stays Web-only. See [ADR 0096](decisions/0096-desktop-guest-and-queue-parity.md).

**Catalog room creation:** Web and desktop source can prefill an editable room name from a discovery title. The user supplies a playable link separately. Interactive verification remains open. See [ADR 0095](decisions/0095-create-room-from-catalog.md).

**Administration scope:** Platform administration is Web-only. Desktop room-owner actions remain separate from platform administration.

**Genre browsing:** Web/API and desktop source includes separate movie and TV genre lists and paginated TMDB discovery. Live provider and interactive client behavior remain unverified. See [ADR 0094](decisions/0094-discovery-genre-browsing.md).

**Voice ducking:** Web and desktop source supports opt-in, device-local attenuation during remote speech for native video and YouTube. Host streams and third-party frames remain excluded. Live audio is unverified. See [ADR 0093](decisions/0093-voice-playback-ducking.md).

**Report escalation:** Web and desktop room owners can explicitly send a report reason and a required note to the restricted Web platform review queue. Admin decisions and owner notes are included in account export v6. Migration 0067 and runtime verification remain pending. See [ADR 0092](decisions/0092-platform-report-escalation.md).

**Administration overview:** Web/API source includes a read-only, server-allowlisted overview of room counts, running browser-session records and tracked media-library bytes. Runtime authorization and totals remain unverified. See [ADR 0090](decisions/0090-restricted-admin-overview.md).

**Desktop interface refresh:** The independent Tauri/React client now uses grouped icon navigation, a collapsible sidebar, a compact top bar and locally hosted Instrument Sans. Home, account, library, social and room screens use the refreshed layouts. Room chat, people, details and settings share a persistent side panel on wider windows. Desktop TypeScript and the Vite production build passed. Native window, device and visual behavior remain unverified. Shared-browser embedding remains open. Android was deferred.

**Room message reports:** Web/API source supports member reports and owner review with bounded details, idempotent submission and explicit decisions. Desktop mounts the report form in the message menu and owner review in room settings. Account export v5 includes the requester’s reports. Migration 0066 and runtime verification remain pending. See [ADR 0089](decisions/0089-room-message-reports.md).

**VPS shared-browser staging:** The supervisor, gateway and an isolated Web release based on 39622bd were staged with rollback retained. Direct API signaling and WebSocket 101 passed. Worker DNS failed initially. Fixed host mappings now pass an isolated Chromium/Neko TURN media smoke on the final supervisor release. runsc, one internal network, no published ports, proxy destination checks and worker cleanup were observed. The uBlock Lite manifest and rulesets were present. Actual blocking remains unverified, so public access stays disabled. The full current local branch is not deployed. See the [handoff](VPS_STAGING_HANDOFF.md).

**Subtitle display preferences:** Web remembers subtitle visibility, text size and contrast on the device. Subtitle files and URLs remain transient. Browser text-track behavior remains unverified.

**Direct-message reactions:** Web/API source supports six emoji reactions with authorized, idempotent updates and live refresh. Account export v4 includes the requester’s reactions. Migrations 0064-0065 and runtime verification remain pending. See [ADR 0086](decisions/0086-direct-message-reactions.md).

**Desktop status:** The standalone Tauri/React client has source for rooms, playback, chat, DMs, friends, discovery, account settings, notifications and media library. Desktop source now includes playback and chat permissions, owner moderation, DM reactions, screening and queue-suggestion management, email-change requests, room creation with scheduling, and local subtitle preferences. TypeScript, Vite production build and offline Cargo check passed. Vite reports large media chunks. Native packaging and runtime remain unverified. Shared-browser embedding remains open.

**Account email changes:** Web/API source supports changing a verified email after password reauthentication and confirmation at the new address. Confirmation revokes all sessions. Migration 0063, configured email delivery and runtime verification remain pending. See [ADR 0085](decisions/0085-account-email-change.md).

**Create a room with a screening:** Web can create a room and then schedule a screening in local time, with recovery for partial or uncertain responses. The screenings page links to the flow. Interactive verification remains pending. See [ADR 0084](decisions/0084-create-room-with-screening.md).

**Room chat moderation:** Web/API source lets owners disable chat and delete room messages. The API blocks new posts and edits while disabled and preserves deletion cleanup. Migration 0062 and live verification remain pending. See [ADR 0083](decisions/0083-room-chat-moderation.md).

**Shared-browser screen presets:** The supervisor accepts a bounded deployment-wide screen setting for 540p/15, 720p/30 or 1080p/30, defaulting to 720p/30. Supervisor typecheck and build passed. Actual capture size, performance and media delivery remain unverified.

**Shared-browser navigation and hardening:** The Web controller can send address, back, forward and refresh input, and viewers can mute local audio. The worker removes Openbox desktop bindings and restricts Chromium internal pages. Cleanup now accepts null-identity stopping tombstones and decodes aggregate activity timestamps. API and supervisor typechecks/builds and Web TypeScript/production build passed. Live worker, navigation, audio and isolation checks remain pending. See [ADR 0082](decisions/0082-shared-browser-navigation-and-hardening.md).

**Production build follow-up:** The Web production build now passes after correcting shared-contract imports for Turbopack. Shared-browser supervisor and gateway builds now write explicit Node package scopes for their ESM applications and CommonJS contracts. Both builds passed. VPS deployment remains blocked by SSH authentication.

**Create a room from a video link:** The Web `/create?video=...` flow asks for confirmation and creates the room and initial queue item in one API transaction. Playback remains idle until started. API build/typecheck and Web TypeScript checks passed. Live browser and database behavior remain unverified. See [ADR 0080](decisions/0080-room-creation-from-link.md).

**Room queue suggestions:** Web and API source let current members suggest HTTPS video links. Owners review and atomically add suggestions to the queue or remove them. Members can view and remove their own suggestions. Migration 0060 is required. API typecheck/build, Drizzle consistency and Web TypeScript checks passed. Runtime authorization, queue events and browser flows remain unverified. See [ADR 0079](decisions/0079-room-queue-suggestions.md).

**Shared-browser worker readiness:** Worker inspection now compares Docker JSON objects independently of key order. The worker retains the pinned health command with a faster startup polling cadence. Its Neko command explicitly disables the default external IP lookup. Web mutation timeouts accommodate the supervisor startup budget, and controller input requires a connected WebRTC transport. Web TypeScript checking passed. Supervisor typecheck and build passed. VPS SSH authentication still fails, so deployment and live worker, media and filtering verification remain pending.

**Playback permissions and staging recovery:** Owners can enable current-member controls for the current source in Web and API source. Source changes, queue advancement and publishing remain owner-only. Migration 0061 is required. API typecheck, build and Drizzle consistency, plus Web TypeScript and production build, passed. Live database and browser behavior remain unverified. The shared-browser release helper now checks the full running gateway build before patching its client; a read-only staging diagnostic and cleanup-aware signaling smoke procedure are available. Supervisor and gateway typechecks and builds passed. The deployment command stopped at SSH authentication. See [ADR 0081](decisions/0081-room-playback-permissions.md) and the [recovery runbook](../deploy/shared-browser/VPS_RECOVERY.md).

**Writing and typography:** Applied better-writing followed by better-typography. Clarified selected Web, desktop and API messages, then added shared type scale, line-height and weight tokens and refined Web and desktop text sizing, wrapping and numeric values. Follow-up review covered small room, account, player, avatar and fallback text. Web, API and desktop TypeScript checks, the desktop production build, stylesheet parsing and token generation checks passed. Visual and assistive-technology review remain unverified.

**Room screenings:** Web and API source now supports scheduling in an existing room, member RSVPs, cancellation, calendar downloads, and reminders for going or maybe members. The Web notification feed opts into the new reminder kind while older clients retain their existing response shape. Updated Web and Desktop account exports use v3 to include current memberships' RSVPs and owned-room screenings. Migration 0059 is required. API typecheck, production build and Drizzle consistency, Web and Desktop TypeScript checks, Rust formatting and offline Rust check passed. See [ADR 0078](decisions/0078-room-screenings.md). Database, browser, reminder delivery and calendar import behavior remain unverified.

**Room controls follow-up:** The Web call provider now disconnects and clears its saved session when a member loses room access, including manually joined calls. Stacked layouts expose a chat shortcut that selects Chat, and the player volume slider remains available in narrow containers. Web TypeScript checking passed. Real-device and LiveKit behavior remain unverified.

**Shared-browser control fixes:** The gateway accepts Neko's specific missing-session response when clearing a fresh member session. The Web SDK adapter now requests control after authorization and releases it on demotion or disposal. Gateway typecheck/build and Web typecheck passed. The staging deployment helper includes a signaling smoke procedure and a guarded flag-disable path. VPS deployment was blocked by SSH authentication. The Web adapter still needs a normal Web release, and live media, control, isolation and filtering remain unverified.

**Shared-browser startup compatibility:** The worker now starts the pinned Neko supervisor with a restricted capability set, drops desktop processes to UID 1000, and removes Chromium's extension-disabling guest flag from a temporary copy of its configuration. Supervisor typecheck and build passed. The [deployment runbook](../deploy/shared-browser/VPS_RECOVERY.md) includes a staged release command. Live worker, extension, isolation and media verification remain pending. See [ADR 0077](decisions/0077-neko-supervisor-startup.md).

**Room and mobile follow-through (2026-12-26):** Explicit account deletion and guest clearing delete rooms still owned by the account, including their room data. Users can transfer ownership first to preserve a room. Automatic guest expiry retains its existing handoff policy. The room player moves title and sync status below the video and improves native YouTube seek and playback-state handling. Room details reject stale responses. Per-tab room presence leases replace the single-room presence slot, and call-state failures back off. Migration 0058 is required before deploying the API. The Web viewport, safe-area spacing, room controls, keyboard behavior and narrow-screen chat layout were adjusted. Web and API production builds, Web and desktop TypeScript checks, API typecheck and Drizzle consistency passed. Browser, physical-device, provider and database runtime verification remain open.

**Shared-browser worker recovery:** The supervisor now defaults to two configurable CPUs per worker, disconnects verified trusted endpoints before deleting a session bridge, and can remove older managed policy volumes. Stopped workers are validated before restart and checked for exact network membership after startup. The VPS handoff reported a failed start on a four-CPU host. See the [recovery runbook](../deploy/shared-browser/VPS_RECOVERY.md) for staging and verification. Live VPS recovery and media checks remain pending.

**Guest account automatic expiry (2026-12-25):** `GuestAccountExpiryService` now sweeps undeleted guest accounts older than 30 days at API bootstrap and every 15 minutes, processing bounded batches with a creation-time/ID cursor. Expiry reuses the account-deletion transaction: owned rooms pass to the longest-standing remaining active member, excluding members whose guest lifetime has already elapsed; rooms with no eligible member are deleted; the guest is tombstoned, sessions/challenges/outbox rows are cleared, and best-effort room SSE, LiveKit and shared-browser cleanup runs after commit. Upgraded accounts (`is_guest = false`) and active guests under 30 days are untouched. The room deletion handoff cutoff now uses the transaction time. API typecheck, build, and Drizzle consistency passed. Local API/PostgreSQL HTTP smoke tests against the development database verified owner-only room deletion, handoff to an active guest while skipping an earlier-joined expired guest, deletion when only an expired guest remained, account tombstoning/session clearing, explicit guest clear returning 204 after the deletion-service refactor, upgraded-account immunity when backdated past 30 days, and the sweep log; LiveKit cleanup was best-effort because the local provider was unreachable. Commit `12e40ec` is pushed and deployed on the VPS staging host (`https://172.233.12.170`, API `https://172.233.12.170:8443`), where `/health/ready` reports ready and live HTTP/DB smoke tests verified the expiry/purge paths before restoring the original test counts. No tests were added; interactive browser/Tauri behavior remains unverified.

**Shared-browser preinstalled extension policy (2026-12-25):** The per-session Chromium managed policy now explicitly force-installs uBlock Origin Lite (the Manifest V3 uBlock Origin build) and SponsorBlock from the Chrome Web Store, allowlists only those extension IDs, blocks all other extensions, pins uBlock Origin Lite to `optimal` filtering, and suppresses its first-run page. Classic Manifest V2 uBlock Origin is not available on current Chromium. Supervisor typecheck and build passed. Extension installation through the mandatory egress proxy, filtering behavior, and all shared-browser runtime gates remain unverified because the trusted gateway/egress/Coturn deployment is still absent; `SHARED_BROWSER_ENABLED` remains false.

**Room settings isolation and account deletion fixes (2026-12-22):** Room detail views now remount per room ID, room details clear while a room loads, and the metadata, access, capacity, password, and ownership panels are keyed by room ID so a previous room's form state cannot appear in or save against another room. Account deletion and guest clearing no longer require a prior manual ownership transfer: inside the deletion transaction, each owned room with another active member is handed to its longest-standing remaining member (recording an ownership transfer), while an owned room with no other member is deleted. Host-stream playback state is cleared with publisher revocation attempted after commit; deleted rooms close active room SSE streams, remove pending invitation notifications, stop active shared-browser supervisor sessions, and request LiveKit room deletion, while transferred rooms keep shared history and notify remaining members. The deletion panels still recommend transferring rooms first and explain the automatic fallback and deletion of owner-only rooms. After account deletion the Web client performs a hard navigation to `/account/deleted?localCleanup=...`; guest clear hard-navigates to `/login` or the deleted page if local draft cleanup failed, so the signed-out account screen is not left mounted. API/Web typechecks, production builds, and `git diff --check` passed; no tests or browser automation were run. PostgreSQL concurrency, LiveKit/shared-browser cleanup, filesystem cleanup, and interactive browser verification remain unverified.

**Room player and side-panel follow-through (2026-12-22):** The room chat is a vertical flex panel with message history taking spare height and a one-row composer; the call panel scrolls inside the sidebar, stage controls stay aligned when prompts wrap, and idle Call media, Virtual browser, and YouTube states use the same stage footprint. YouTube’s idle/loading/error surface fills the player stage with the same centered media mark as the empty player state. The YouTube embed keeps the outer video frame’s 16:9 sizing in the normal room layout; fullscreen uses the available stage height. YouTube uses a title-free Watch status strip above the iframe so app status and unload controls do not cover provider title/settings controls; the strip fades during idle playback while YouTube keeps its native controls. Other sources retain their title/status overlay. The official YouTube embed keeps native controls, including its fullscreen button; Watch’s room fullscreen remains available to keep chat alongside the player. In Player, call picture-in-picture shows up to four active camera/screen feeds together and opens the full Call media stage when more feeds are active. Queue form actions are explicit: **Add to queue** queues, **Play now** changes the current source; a local-file queue item stores only its sampled fingerprint reference, and choosing it for playback requires a matching file on each device. Player play/pause updates local media immediately while the room command synchronizes members. The API materializes the current position before pause, rate, and loop changes so the saved paused timestamp is current; URL/YouTube playback snapshots restore room position after refresh. Browser-local file bytes remain device-only and need reselection after a hard reload. Local playback stream quality uses the shared automatic/manual profiles, publishes named simulcast layers, and offers viewers only layers at or below the publisher/source cap. The player labels a local file as **This device**, **starting room stream**, **sharing to room**, or **Host stream** as applicable. On one-column layouts, the room-header jump link now says **Chat**. The direct-message page now fills available viewport height, with independently scrolling conversation/history panes and a bottom composer; its input and character counter use the shared 2,000-character contract limit. Local subtitle file selection was already wired in Player settings. Firefox/Brave receive an honest app-round-trip fallback for the network indicator; it does not claim media throughput. New guest profiles default online presence to on. Room membership events refresh the current member list; a call-state 404 now triggers one membership refresh and retries with a 15–60 second backoff so a transient or stale route response cannot permanently disable host-call polling. The API bootstrap now finds the repository `.env` when started from the workspace or package directory; the local Web proxy and API both target port 3001, PostgreSQL reports ready, and the protected call-state route returns 401 through the Web proxy without a session. Web Push remains disabled when `VAPID_SUBJECT` is absent, without preventing API startup. Web/API typecheck, API build, and diff checks passed before this final player change. No tests or browser automation were run; YouTube resume/refresh, LiveKit joining, data-channel disconnect behavior, local stream publishing, permission prompts, and layout rendering remain runtime-unverified.

**Room call and chat follow-through (2026-12-21):** Host-started calls auto-join members muted and retry failed or dropped guest connections with capped exponential backoff while the host remains in call; a guest’s manual Leave/Cancel choice suppresses retries until the host ends that call. Call-state polling keeps the last known host state when LiveKit reports unavailable, and disconnect waits for an in-flight signal connect/reconnect to settle. Microphone permission prompts no longer block participant/video-track setup. Incoming room media opens Call media, private screen previews expose the explicit **Share with room** action in the stage, remote screen tracks refresh on subscribe/mute/unmute, and newly arriving tiles clear a stale single-tile focus. Fullscreen/theater keeps stage switching and call controls available with chat; its fullscreen button and F shortcut work from Player, Call media, or Virtual browser stages, with F ignored in text fields/dialogs/menus. Room message text no longer opens the action menu on an ordinary click; own messages use a separate right-aligned treatment, and Tab from a message menu continues through the page. The private media library loads when opened and exposes direct **Play now** and **Add to queue** actions for each upload. The selected local File stays in an app-root in-memory room cache across client route changes and is never written to browser storage or sent to the API. Guest-enabled invite creation now defaults on in the UI, attempts to copy the new link, and shows a manual-copy fallback; bodyless room leave requests survive Next's empty POST stream, and newly generated guest display names include the same collision-resistant random identifier as their unique username. Web and API typechecks and diff checks passed. No tests or browser automation were run. LiveKit/browser permissions, clipboard, fullscreen, local-file playback and server integration remain runtime-unverified.

**Guest identity ladder (2026-12-21):** Unified Watch's invite-link guest and temporary account under one **Guest** concept across Web, API, shared contracts, database identifiers, and source file names. `anonymous` / `isAnonymous` / `is_anonymous` / `/auth/anonymous` became `guest` / `isGuest` / `is_guest` / `/auth/guest`; migration 0055 renames the stored column (migration 0054 remains the applied anonymous-account migration). Invite-link guests remain cookie-scoped, room-bound, playback-only, revocable and capacity-counting without a user row. The landing page now defaults to **Continue as guest** to create a temporary guest account, while `/join` presents link viewing first. Invite-link viewers in the guest room get a prompt that preserves playback and offers **Continue with a guest account** or **Sign in**; choosing the guest account creates it when needed, promotes the room seat with `POST /room-guest/:id/promote` using both cookies, clears the guest-only cookie and opens the room. A guest account can upgrade in place with `PATCH /auth/guest` (`{email,password}`), keeping its user ID, rooms, memberships, history and watchlist while a verification link is issued; until verified it is treated as a pending upgraded account and cannot appear in social search, friend requests, friendships or DMs. Pending-upgraded accounts also cannot delete their account until verification. Migration 0055 was applied to the local `watch` preview database on 2026-12-21 (56 journal entries; `users.is_guest` and the updated credential check verified) and the API was rebuilt and restarted. Local HTTP smoke tests through the Web proxy covered guest creation and settings, in-place upgrade preserving the user ID in a pending state (excluded from friend search, friend requests, password login, profile-photo removal and account deletion until verified), verification, account deletion, guest clear, invite-link join/view, and atomic promotion from link guest to room membership with both cookies and link-cookie clearing. API typecheck/build, Web typecheck/production build, and Drizzle consistency passed; no tests were run. Interactive browser/Tauri UI, email-provider delivery, expired/revoked/locked/full invitation conflicts, guest expiry/owned-room cleanup and rate-limit behavior remain runtime-unverified (ADR 0076). See [guest invite scope](development/GUEST_INVITES.md).

**Guest account safeguards:** Sign-in, email verification, password reset and sign-out now preserve an active guest account until it is explicitly cleared. Clearing checks the account ID shown in settings, preventing a stale tab from clearing a different account. Settings disclose the 30-day lifetime. API and web typechecks passed. A local HTTP walkthrough returned 409 for an account switch and stale clear, followed by 204 for the intended clear. Clearing now hands each owned room with another active member to its longest-standing member and deletes owner-only rooms (2026-12-22); automatic expiry of guest-owned rooms remains open.

**Local account preview:** Empty guest POST and DELETE requests now pass through the web proxy. Migration 0054 was applied locally and the API preview restarted from current source with local development email links. A local HTTP walkthrough returned 200 for guest creation, 204 for clearing, 409 for a taken username and 202 with a local verification link for a new account. API and web typechecks passed. The web preview was restarted after a production build replaced its development manifest. Guest account integration and interactive browser review remain open.

**Public Web entry and private navigation:** The landing page is public, and the dashboard moved to /home. The web proxy checks the account session before serving private app routes and preserves supported return paths for sign-in. Join, verification, password reset and account deletion render without the app sidebar or search. Guest-enabled invites remain open to signed-out visitors. The Web production build passed. In a separate local API walkthrough, signup, verification, guest redemption, repeat redemption, room scoping and revocation behaved as expected. Browser layouts and live playback providers remain unverified.

**Guest YouTube and link revocation:** The guest view uses the official synchronized YouTube player after the server checks the room’s current video and the guest grant. Exhausted links stay revocable while a guest session remains active. API and desktop typechecks, Rust formatting, and Web production build passed. Migration 0053 was applied to the local preview database. The running API needs to pick up the new eligibility route. Live player behavior remains unverified.

**Guest invitation access (2026-12-20):** Hosts can allow guests on new links. The web guest room follows the host’s direct HTTPS video or supported HLS playback. Redemption uses an independent HttpOnly room cookie, current invite checks and room capacity. Migration 0053 is generated. See [guest invite scope](development/GUEST_INVITES.md) for runtime verification and source limits.

**Web workflow follow-through (2026-12-20):** Direct Play, queue row Play, visible call controls, a Virtual browser availability entry, standalone login and registration, and room queue shortcuts from Watchlist and Library are in source. Duplicate usernames now return a usable field error. Explicit local email-link mode takes precedence for a loopback development origin. API compile and Web production build passed. The running preview serves the standalone auth page. Signed-in playback, capture, sign-up and delivery require interactive verification. Guest invite redemption remains open.

**Web design follow-through (2026-12-20):** The Home create-room action opens the form from Rooms. Media sources and queue have distinct dialogs. Selecting a queue item now preserves its server-side identity and shares the existing owner-only path and library authorization with Next. The web redesign also adds exact invite expiry and use limits, improves account entry and recovery, and wraps Discovery, Library and History at narrow widths. Web production build, API typecheck and the local signed-out home response were checked. Signed-in runtime review of the final UI and playback paths remains open.

**Web redesign (2026-12-20):** The responsive web shell, player controls, room navigation, chat, queue, watchlists, discovery, account and library surfaces use the updated design. Existing invitations, message links and signed-in room access are surfaced in the UI. The new Watch mark is included in web and desktop builds. Web and desktop builds were checked locally. The final layouts still need a manual browser review. External media playback is tracked separately. See [design system](DESIGN_SYSTEM.md), [Stitch ideas](STITCH_WEB_GAPS.md) and [WatchParty port gaps](WATCHPARTY_WEB_GAPS.md).

Last updated: 2026-12-21. Canonical project status.

**Latest local diagnostics (2026-12-20):** Dev logs exposed a missing Web proxy route for YouTube eligibility, a direct-message unread subquery that treated SQL aliases as physical tables, a watch-history timestamp aggregate returning a non-Date, and an untyped integer CASE branch in queue reordering. The proxy route now validates the shared YouTube eligibility contract; the API query uses typed columns and queue positions are explicitly cast. Desktop now displays serialized API errors and explains that email verification happens in the browser before returning to sign in on Desktop. API compile, Web and Desktop typechecks, and diff checks passed; API/database and Web health return ready/online, and the YouTube proxy now reaches API authentication instead of returning route-not-found. Signed-in DMs, history writes, queue reorder, YouTube eligibility, and native browser-permission flows remain unverified. LiveKit, YouTube Data API, and TMDB credentials are now present in the ignored local .env and API preview config; signed-in provider behavior remains unverified. Resend and EMAIL_FROM are unset. VAPID keys were generated locally, but push remains disabled until a real VAPID_SUBJECT contact URL/email is configured.

The feature paragraphs below include milestone-time notes; their tool and verification status describes the check when each note was written. Use the current environment and build status in the latest summary paragraphs below for today's state.

**Current Web and Desktop checks (2026-12-20):** Web typecheck and production build, plus the independent Desktop TypeScript and Vite production build, passed after accessibility refinements to room-name errors, presence privacy guidance, auth notices, notification preferences, and room invitation feedback. No tests were run. Screen-reader and browser interaction remain unverified; Desktop still reports the existing large LiveKit and HLS async chunks, and Tauri packaging/runtime remains unverified.

**Local preview and request fixes (2026-12-20):** Web is running on `127.0.0.1:3400`, API on `127.0.0.1:3401`, and Desktop UI on `127.0.0.1:3402` because Windows reserves the usual development ports. Next.js reconstructed the internal URL with `localhost` while the browser Host and Origin used `127.0.0.1`; same-origin checks now compare against Host and the forwarded protocol. Local API development checks also allow both loopback hosts on port 3400. Empty invalid signup and room-create requests reach API validation on both origins; foreign origins remain rejected. Friend actions now recognize an empty request stream for bodyless accept/decline/cancel operations. Room detail panel keys are unique. Targeted room-invitation acceptance now treats an empty POST stream as a bodyless request instead of demanding JSON; a no-session probe reached API auth (401) rather than the proxy's prior 400, while signed-in acceptance remains unverified. Voice requires LiveKit credentials, YouTube eligibility requires `YOUTUBE_DATA_API_KEY`, shared browser is off without its supervisor/gateway, and media processing is explicitly disabled locally. Web typecheck/build and Desktop TypeScript/Vite build passed; the Tauri window was launched with Cargo and reports responsive. No test account, room, or friend mutation was created by validation requests.

**Shared-browser supervisor source (2026-12-20):** Added a private mTLS supervisor with distinct API/gateway certificate roles, atomic session state and a single-process lock, retryable start/stop tombstones, bounded worker capacity, 24-hour expiry, and periodic cleanup. The Docker adapter requires rootless Docker, `runsc`, the preloaded pinned Neko 3.2.0 digest, an 18-second Neko health gate, and exact per-session internal-network, resource, mount, and no-published-port checks. Chromium gets a mandatory managed proxy policy in a read-only named volume; per-session Coturn REST credentials are generated from a private secret. Supervisor, gateway, and API TypeScript checks pass; no tests or Linux/Docker/Neko runtime checks ran. The gateway/egress/TURN trusted containers, DNS-pinning proxy implementation and host firewall, and deployment bundle are not yet present, so this source is not end-to-end ready and `SHARED_BROWSER_ENABLED` remains false.

**Shared browser session and Web client source (2026-12-20):** Added the shared session/grant contract, Drizzle schema and migration 0052, NestJS owner/member lifecycle routes with hashed short-lived grants and an mTLS supervisor client, same-origin Next.js proxies with strict gateway-cookie validation, and a default-off Neko v3.2.0 room client with separate controller input handling. Room member removal, bans, account deletion, and ownership transfer revoke grants and update controller state. API and Web typechecks passed; migration 0052 is applied to the freshly initialized local `watch` database. The supervisor implementation, Watch gateway, isolated browser worker, DNS-pinning egress, TURN path, background expiry/reconciliation, active-socket closure, and deployed runtime are still missing, so the feature must remain disabled.

**Shared-browser gateway grant inspection (2026-12-20):** Added strict single and bounded batch grant contracts plus `POST /internal/shared-browser/grants/introspect` and `.../introspect-batch`, authenticated with a 32-byte base64url server credential and timing-safe comparison. Batch checks handle up to 50 tokens in one database query and preserve request order. The API hashes opaque grants and returns only current membership/session state, permission, revision, and bounded expiry; invalid, revoked, expired, stopped, or nonmember grants return null. API typecheck and build passed; no tests ran. The token still needs TLS and private network restriction; no active-socket closure or Neko session gateway is implemented, so the feature remains disabled.

**Shared-browser gateway source (2026-12-20):** Added a separate dependency-light Node gateway package for bounded private grant introspection, exact same-origin Neko `whoami` and WebSocket signaling paths, private supervisor lease requests, per-member Neko identities, permission updates, periodic grant reconciliation, and active WebSocket closure. The pinned Neko client patch disables remote clipboard writes, adds abortable authentication, and forces relay-only ICE in the Watch adapter. Gateway, Web, and API TypeScript checks pass; patch application was checked; no tests or runtime checks ran. The supervisor lease endpoint, isolated Neko worker, DNS-pinning egress, TURN relay, and deployment wiring are absent, so the gateway cannot run end to end and `SHARED_BROWSER_ENABLED` stays false.

**Neko runtime configuration audit (2026-12-20):** Recorded the GHCR multi-architecture Neko Chromium 3.2.0 candidate digest, per-worker `NEKO_SESSION_API_TOKEN`, explicit object member provider, secure/HttpOnly internal cookie behavior, and separate frontend/backend TURN ICE settings in ADR 0075. The gateway no longer requires an undocumented SameSite attribute on a cookie it forwards server-to-server. No image was pulled or runtime verified; sandbox compatibility, the 2 GiB shared-memory example, TURN reachability, and all workload limits still need measurement.

**Supervisor contract and controller socket enforcement (2026-12-20):** Added framework-neutral request/ack validators for the API's session start/controller/stop protocol, applied them at the API mTLS client, and documented the matching gateway lease contract. Gateway reconciliation now closes the affected user's active WebSocket before applying a changed controller profile; reconnect must pass current grant introspection. API and gateway typechecks pass. Revocation still depends on gateway reconciliation, and no supervisor/runtime test is available yet.

**Neko per-member permission source audit (2026-12-20):** The exact v3.2.0 source confirms that updating a Neko member profile updates the active session; disabling `can_host` clears host status, and removing the session tears down active WebSocket/WebRTC connections. The gateway should provision distinct Watch-member identities, deny clipboard/media sharing, and enable hosting only for the assigned controller. The exact image and configured provider still need live verification; no Neko runtime or provider credentials were added.

**Desktop TMDB discovery port (2026-12-20):** Desktop now has authenticated trending/search/details commands through the in-memory Rust session client, shared TypeScript response validation, responsive discovery UI, and explicit metadata-only saves/opens for personal and room watchlists. Web and API use the same framework-neutral discovery contract. Web/API typechecks and the Web production build passed; the Desktop TypeScript/Vite production build and offline locked Rust build passed. No tests were run. The TMDB token is not configured, so provider, image/logo, system-browser and packaged Tauri runtime behavior remain unverified; TMDB developer API use is noncommercial, and commercial use needs a license (ADR 0008).

**Desktop connection estimate display (2026-12-20):** The room voice panel now shows WebView connection state and optional effective type, downlink, RTT, and Data Saver hints. It makes clear that these values are approximate and do not measure actual room media throughput; it adds no network probes or API collection. Desktop TypeScript/Vite build passed. Network Information API support and displayed runtime values remain unverified (ADR 0030).

**Desktop Home dashboard (2026-12-20):** Sign-in now opens a dedicated Home view with room and discovery actions, a bounded room list, and focused service-health, online-friends, and recent-history previews. Health uses the existing Tauri API command; friends and history use their existing validated response boundaries, and the history preview does not open media URLs. Desktop TypeScript checking and Vite production build passed; no tests were run. Layout, screen-reader behavior, and Tauri/WebView runtime remain unverified; the existing LiveKit and HLS chunks still exceed 500 kB.

**Shared-browser supervisor and egress design (2026-12-20):** Current upstream research confirms Neko v3.2.0 remains the candidate and documents separate REST, WebSocket, and WebRTC paths. A 39.6 kB client tarball inspection found a cookie-auth path when autologin is disabled; this does not verify the provider/gateway permission model. ADR 0075 records a dedicated Linux supervisor, constrained per-session workloads, DNS-pinning egress, a limited TURN route, and a Watch-owned lifecycle. No dependency, image, migration, route, test, or runtime was added. Image/runtime compatibility, WebSocket authorization, egress enforcement, durable revocation, quotas, and all security gates remain unverified; the feature stays off.

**Playback module organization (2026-12-20):** Moved local/shared subtitle source selection from the room player composer into a focused hook. Behavior is unchanged; the Web TypeScript check passed. No tests or runtime checks were run.

**Shared browser architecture (2026-12-20):** The legacy reference uses Neko for its actual shared-browser feature, but its container grants `SYS_ADMIN`, mounts host certificates read/write, and its gateway does not independently recheck Watch room membership. ADR 0074 selects Neko v3.2.0 as the first engine candidate, not as a security boundary. Shared browser remains unimplemented and off until a separate supervisor, per-session isolation, controlled egress with DNS-rebinding defenses, Watch-owned membership/controller authorization, quotas, and idle cleanup are in place. No image, package, migration, or runtime was added.

**Mobile navigation and account touch controls:** Navigation buttons, links, and the collapsed create action now use at least 44px targets whenever any coarse pointer is available. Auth form text actions, account session refresh, and account deletion also receive touch-sized targets in their owning stylesheets. No tests or device checks were run; browser and real-device behavior remain unverified.

**Official YouTube room playback (Web/API/Tauri source implemented):** Web and Tauri now share the official IFrame player lifecycle and synchronized controls through `packages/youtube-player`; each platform keeps its own API transport and room adapter. Tauri validates IDs in Rust, calls the existing member/source-checked eligibility endpoint through its in-memory authenticated client, and has a scoped CSP for YouTube's API/widget scripts and embeds. Both clients explicitly load the privacy-enhanced player, preserve provider controls/branding, disclose provider data use, offer external fallback links, and record initial progress only after explicit load, positive duration, and synchronization to the current room revision. Later progress uses fresh IFrame reads on pause/end and samples every 60 seconds while playing; final source-exit writes are best effort when the 15-second floor or an in-flight request applies. History stores a canonical YouTube URL derived from the validated video ID. Web and Tauri recorders pin an expected account ID per session; the API rejects mismatches before writing. Web typecheck and production build passed on 2026-12-19; the full Desktop TypeScript no-emit check passed after resolving existing diagnostics; the previous Rust formatting/offline check remains applicable because Rust did not change in this slice. Desktop React dependencies are installed from the independent lockfile; the desktop TypeScript no-emit check passes; the Vite build still stops because `@rolldown/binding-win32-x64-msvc` is missing. `YOUTUBE_DATA_API_KEY` is unset, so provider eligibility and browser/WebView playback remain runtime-unverified; YouTube Watch History source is present but its runtime behavior is unverified. Eligibility limits remain process-local and need shared quota state before multi-instance scaling (ADR 0073).

**Message attachments (Web/API and Tauri source implemented):** Room chat and direct messages support explicit raw streamed uploads, up to five files per message and 4 MiB per file, attachment-only messages, owner-only deletion of pending uploads, ordered retry identity, and IndexedDB outboxes that store attachment metadata/IDs but not file bytes. Tauri now uses focused session-backed Rust upload/download/discard commands and React attachment picker/list modules; both clients show safe raster previews or user-triggered downloads, and reply previews expose a safe count without filenames for attachment-only messages. A private `MEDIA_STORAGE_PATH/message-attachments` namespace, sniffed PNG/JPEG/GIF/WebP inline rendering, forced downloads for other files, current membership/block/conversation authorization, shared quota accounting, and cleanup reconciliation are implemented in source. Migration 0051 is applied to the isolated verification database; the migration journal contains 52 entries through 0051 and Drizzle consistency passed. No tests or feature runtime checks were run. Desktop dependencies are installed and the TypeScript no-emit check passes; the Vite build still lacks its Windows binding, so attachment UI build and Windows WebView behavior remain unverified. Pending uploads expire after 24 hours; attached files survive account tombstoning with shared history. Uploading reservations are now invalidated with pending unattached records inside the tombstone transaction, and their staging/stored files are removed after commit; the uploader account check rejects late finalization. The periodic reconciler removes any staging/stored orphan left by a concurrent or crashed writer after its one-hour grace. Android attachment support remains open (ADR 0072).

**Web message UX and virtualization:** The sign-in page now links to the existing room and invitation flows, and the rooms dashboard no longer exposes internal implementation-status copy. Room and direct-message virtualized histories use stable message-key selectors so unrelated typing and reaction updates do not rebuild the loaded key-index map. Web typecheck and production build passed; no tests or browser performance measurements were run.

**Mobile chat touch polish:** Room-chat send, paging, new-message, room-leave, and attachment-remove controls get 44px touch targets; chat hover feedback is limited to hover-capable fine pointers. Form text sizing uses the shared responsive policy below. The Web production build passed. No tests or real-device checks were run; touch rendering remains unverified on iOS/Android browsers.

**Global mobile form text:** The responsive stylesheet sets form inputs, selects, and textareas to 16px wherever any coarse pointer is available, excluding checkboxes, radios, and range controls. This applies across auth, account, room, messaging, discovery, media-library, and playback forms. No tests or device checks were run; per-screen layout and mobile keyboard behavior remain unverified.

**Safari fullscreen compatibility:** Room cinema mode now prefers standard or WebKit-prefixed fullscreen on the player wrapper and listens to both document event paths. It falls back to native video fullscreen only when wrapper fullscreen is unavailable. The Web production build passed. No tests or device checks were run; Safari/iPhone event delivery, streamed video fallback, caption presentation, and native controls remain unverified.

**Room playback touch controls:** Queue actions get 44px targets whenever any coarse pointer is available, and hover feedback is limited to fine pointers; form text sizing uses the shared responsive policy. The Web production build passed. No tests or device checks were run; mobile layout and touch behavior remain unverified.

**Web accessibility refinements:** Direct-message unread badges now expose the full unread count to assistive technology while keeping the visual badge compact. The room seek slider announces formatted position and duration, matching the visible playback clock. Web typecheck and production build passed on 2026-12-20; screen-reader output with live conversations and loaded media remains unverified. No tests were run.

**Porting baseline:** Development continues as a selective port from the existing `watchparty` OSS baseline. Adapt reusable Web/API behavior to this repository's Next.js/NestJS contracts and focused modules, use Watch branding, and update legacy hosting/security choices instead of inheriting them unchanged. The Tauri client remains independent of Next.js server code; Android follows stable, database-verified API contracts.

**Free-feature port audit:** No Stripe, Firebase, billing, premium-tier, or paid-feature implementation/dependency was found in the Web, API, Desktop source or package manifests checked on 2026-12-13. “Subscription” references in the matched runtime code belong to browser push delivery or in-process event streams. Existing account, room, media, and social feature gates should continue to be reviewed against the all-features-free requirement as porting proceeds.

**Local database baseline:** On 2026-12-20, migrations 0000–0051 were applied to the isolated `watch_verify_20261213` PostgreSQL database; its journal has 52 entries, and Drizzle consistency passed with that database explicitly selected. Separately, the `watch` database was intentionally dropped and recreated inside the existing Compose PostgreSQL container, then migrations 0000–0052 were applied; its journal has 53 entries. PostgreSQL and Redis Compose containers are healthy; API queue behavior remains unverified. The API build passed and both health endpoints return `ok` against the local `watch` database. The `watch` database now contains fresh migration state and no prior user data; it is not VPS staging data. No feature behavior tests were run; authorization, concurrency, storage, and multi-account behavior remain unverified.

**Web HLS data-use estimate:** Room and personal-library playback now show approximate MB/min derived from the active HLS.js rendition's advertised bitrate. Native HLS stays browser-managed and shows no estimate. The scoped code review found no blockers; Web typecheck and production build passed, with no tests run. Browser rendition-switch and screen-reader behavior remain unverified (ADR 0066).

**Tauri HLS data-use estimate:** Desktop playback now reports approximate MB/min from HLS.js `LEVEL_SWITCHED` events alongside the quality controls. The estimate clears on source changes and is omitted for native WebView-managed HLS. No tests or dependencies were added; desktop package typecheck and WebView behavior remain unverified because desktop packages are unavailable (ADR 0066).

**Tauri room camera and screen sharing:** The room voice panel exposes explicit camera capture and screen sharing. Camera device inventory is enumerated without requesting capture permission; users can choose a camera before turning it on, and there is no silent fallback when a selected device disappears. Camera quality offers Automatic, Data saver, Standard, and High capture targets; it follows the shared account Data Saver mode until changed for the room, and applies target dimensions at camera start. Camera and screen share use framework-neutral quality policies also consumed by Web. Screen-share quality offers Automatic, Extreme Data Saver, Data Saver, Standard, and High; its selected profile freezes with the private screen preview and controls capture targets plus LiveKit bitrate/frame-rate caps. The controls display only local track dimensions and rounded frame rate when WebView2 reports them; device identifiers and labels are not included. Screen capture stays private until explicit publish; screen audio is opt-in. The room panel now also offers an off-by-default, room-session-only camera shutoff for supported very-poor connection estimates sustained for 15 seconds. It never turns the camera back on automatically, and the control explains that download estimates are only rough upload proxies. Separate modules manage camera-device inventory, actual capture readout, quality policy/presentation, auto-disable policy and lifecycle, camera and screen lifecycles, capture and LiveKit media. The Tauri WebView allows only the `DisplayCapture` permission kind, and remote camera/screen tracks render in video tiles. Strict targeted TypeScript checking passed for the shared auto-disable contract and affected Desktop module graph using cached Web React/LiveKit types; the full Web typecheck also passed. No tests or dependencies were added. Windows WebView2 permission/picker/capture/device labels/profile output/readout/auto-disable/audio, LiveKit behavior and full desktop build remain unverified (ADR 0038, 0068–0071; issue LK-003).

**Reference host-stream port:** The reference `watchparty` pull is up to date at `24f23f1a`; the target Watch repository has no Git remote configured. Web/API/Tauri source now supports explicit streaming of a matched local video element through a dedicated UUID-generation LiveKit room. The API limits publishing to the current owner, subscription to current members and the active source/session, and generation-bound stop/revocation. Guests can select host playback or their matching local copy. Migration 0050 adds nullable `stream_session_id` and is applied to the isolated verification database. API/Web typechecks and builds, Drizzle consistency, Rust formatting/offline locked check, and diff check passed for the Web slice. Tauri Rust transport compiles offline and seven changed TypeScript modules passed syntax-only transpilation; stream capture, LiveKit operations, and React session state now live in focused modules. The desktop TypeScript no-emit and Vite production build plus offline locked Cargo build pass; Tauri packaging/runtime remain unverified. No tests were run. Browser/LiveKit/database runtime remains unverified. Unjoined stateless JWTs may remain valid in their isolated old room until the 60-second expiry. No conversion, upload, or OS screen capture was added (ADR 0067).

**API media-storage responsibilities:** HLS renditions, thumbnails, and processing-attempt artifacts now have a focused storage provider separate from upload parts and original media files. Both providers share validated private path helpers; media-library playback, room playback, and reconciliation use the rendition provider directly. API typecheck and build passed, and a scoped review found no security or cleanup regression in the moved methods. No behavior tests were run; filesystem and PostgreSQL runtime behavior remain unverified.

**Tauri API transport responsibilities:** The shared transport module now re-exports focused media-transfer, event-stream, and account-deletion request modules while retaining the shared client, cookie jar, configuration, and common JSON transport. Offline locked Cargo check and `cargo fmt -- --check` passed; an independent review found no request or session behavior regression. Windows packaging and desktop runtime remain unverified.

**Web navigation shell:** The home page and shared `AuthFrame` now use one route-aware sidebar. It collapses to an icon rail on desktop and opens as a keyboard-contained drawer on narrow screens; Escape and close restore focus to the Menu button, and notification unread state remains in the shared link. Crossing to desktop closes the modal drawer and releases the focus trap; desktop navigation clicks do not target the hidden mobile toggle. The mobile drawer slides from the inline-start edge in RTL. Web typecheck and production build passed on 2026-12-20. At 320px, the browser review found no horizontal overflow; keyboard activation opened the drawer, Tab reached navigation links, and Escape closed it. The desktop rail measured 76px when collapsed. A programmatic 860px-to-862px resize closed the drawer and restored body scrolling, but focus landed on the document body; real-window focus retention, the exact 861px boundary, 200% zoom, and RTL rendering remain unverified.

**Account deletion policy and copy:** The accepted policy preserves shared DM/room history and requires owned-room transfer before deletion. API/Web/Tauri source implements password reauthentication, typed confirmation, tombstoning, private-data cleanup, and a distinct room-membership race response. A shared TypeScript conflict contract now preserves `ROOMS_REQUIRE_TRANSFER` and `ROOM_MEMBERSHIP_CHANGED` through the Web proxy, matching the API and Tauri response handling. The Web completion page says the profile was anonymized rather than implying the tombstone row was physically deleted. API/Web typechecks, API compile, Web production build, and diff checks passed on 2026-12-16. Migration application is verified only in the isolated database; the feature-specific deletion flow, room-transfer conflict, retained history, filesystem cleanup, and native behavior have not been exercised at runtime. The attempted local API walkthrough was denied by automatic approval review, so no API process was started and no feature behavior test was run.

**Home page actions and responsibility split:** The home route is now a thin server-side composer. Hero copy and room/invitation links live in a focused component, while API/database health polling and status UI live in a client component. The page links to `/rooms` for room creation and `/join` for invitation-based joining; the existing routes handle sign-in and account creation. Web typecheck and production build passed on 2026-12-20. At 320px, the browser review found no horizontal overflow. `/rooms` reached its unavailable state while the API was stopped; `/join` showed the missing-token state without an invitation. Authenticated room creation and invitation joining remain unverified.

**Media-library polling ownership:** Web upload-completion recovery polling, abort-controller tracking, and terminal success/failure callbacks now live in a dedicated hook separate from account library state and transfer orchestration. Web typecheck and production build passed on 2026-12-16; browser upload recovery and account-switch behavior remain unverified.

**Resumable media upload finalization:** API source records completion state/error per upload and persists processing sessions for recovery after restart. A dedicated `MediaUploadCompletionWorkerService` owns the recovery timer, bounded FIFO, streaming/hash assembly, asset persistence, and failed-worker cleanup; the request-facing service owns complete/cancel operations. Web completion status polling and its abort lifecycle now live in a focused hook, separate from account and transfer orchestration. Processing is excluded from session expiry, and recovery uses a partial database index. Migrations 0045–0046 are applied to the isolated verification database; the repository `.env` targets the legacy `watch` database, so it was not used. API/Web typechecks, API compile, Web production build, previous Drizzle consistency, Tauri Rust formatting/offline locked check, syntax-only Desktop TypeScript transpilation, and diff checks passed; no tests or dependencies were added. Persisted status is available, but byte-level assembly progress is not. This is single-process per persistent volume; multi-instance coordination and upload runtime behavior remain unverified (ADR 0005).

**Aggregate private-media storage admission:** Production upload reservations, subtitle additions, and profile-photo saves now require a positive `MEDIA_STORAGE_LIMIT_BYTES` configuration. A PostgreSQL transaction-scoped advisory lock serializes cross-account reservations and counts media, subtitle, active-upload reservation, and profile-photo bytes; upload completion takes the same lock while transferring its reserved bytes to a completed asset. This is a logical content limit; temporary assembly/staging files and orphans still need volume headroom and monitoring (ADR 0061). API typecheck and compile passed on 2026-12-16; DB concurrency and disk behavior remain unverified.

**Media metadata processing, private HLS, and thumbnails:** Source includes durable per-asset jobs, owner-scoped Web status/retry/cancel, shared wire validation, a BullMQ coordinator, and a network-disabled FFprobe/FFmpeg processor. Migration 0047 adds metadata jobs; migration 0048 adds derived-byte accounting and finalized HLS rendition inventory; migration 0049 records private thumbnail dimensions/bytes. The worker reserves quota before processing, stages one attempt-scoped hard link, exposes only that source through a read-only processor mount, and retains the attempt/reservation until result acknowledgement. The isolated processor writes bounded H.264/AAC fragmented-MP4 HLS renditions and an optional ≤640px/1MiB JPEG poster; the trusted worker validates and installs both under the same attempt fencing and accounts their combined bytes. The API exposes owner-authenticated, private/no-store thumbnail delivery; the Web library lazily displays available posters and refreshes its thumbnail state after processing completes. API owner and room routes recheck access on manifests, playlists, and segments; queue snapshots use HLS when finalized and otherwise keep original playback. Personal-library playback reuses the room player shared HLS adapter, account Data Saver preference, browser network estimate, and quality selector; HLS.js playback now shows approximate MB/min from the active level's advertised bitrate. Native HLS makes no bitrate estimate because the browser does not expose its selected level (ADR 0066). API, worker, processor, and Web typechecks passed; Drizzle consistency, Compose configuration, processor syntax, and diff checks passed. No tests, image build, migration apply, or runtime processing/playback were run. Docker is unavailable; keep `MEDIA_PROCESSING_ENABLED=false` until PostgreSQL, Redis, storage, processor isolation, retries/cancellation, quota transfer, and browser behavior are verified. Approximate FFmpeg timestamp progress is implemented in source under ADR 0065; processor/worker restart and percentage accuracy remain runtime-unverified.

**Media library browsing:** The Web library now filters stored assets locally by filename, which keeps larger libraries searchable without sending search terms to the API. The Tauri asset list now uses the same local filename search in a focused presentation component; no Rust transport or package changes were needed. The Web panel copy also reflects current behavior: room owners can play eligible MP4/WebM uploads or add them to a room queue; other accepted formats remain download-only and uploads are not transcoded. Browser accessibility and desktop runtime behavior remain unverified.

**Online-friends home preview:** The signed-in landing page now shows up to four friends whose presence is reported as online by the existing privacy-filtered friend-book endpoint. It reuses `readFriendBook` and profile avatars, clears the list before visible/page-show refresh, and links directly to a conversation. No migration or endpoint was added; PostgreSQL, two-account privacy/block behavior, browser account switching, and runtime remain unverified.

**Virtualized Web chat histories:** Room and direct-message history now share a variable-height TanStack virtual list with stable message keys, measured rows, overscan, focus retention for offscreen action rows, end-follow behavior for new messages, and message-key anchoring when older pages prepend. The API cursor/page behavior is unchanged; loaded message data remains in memory while rendered rows stay bounded. Web typecheck and production build passed on 2026-12-15; browser long-history, reflow, keyboard/screen-reader, and scroll behavior remain unverified (ADR 0060).

**Private media playback history:** The Web library player now records an owner's private asset in the existing account watch history after metadata loads, with periodic and pause/end progress updates. A history action can resume from the saved position using a bounded, validated navigation parameter; the stored source URL stays query-free, and playback still requires a user gesture. The home page shows up to three recent items for signed-in users, hides the preview for signed-out/empty/unavailable states, and clears/reloads it when the page becomes visible again. Streaming uses the authenticated owner-only byte route. The shared recorder is feature-scoped under watch history and reused by room playback. No API or database change was needed. Browser seek behavior and PostgreSQL persistence remain unverified (ADR 0059).

**Saved subtitle sidecars:** Web/API source lets an owner convert an SRT or VTT file into a private, text-only WebVTT sidecar on an MP4/WebM library asset. Tracks are capped at 512 KiB each and eight per video; their bytes count against the 10 GiB library quota. Owners manage tracks in the Web library, and current room members can select them locally through authenticated routes that recheck membership, the live queue share, and the active asset owner. Migration 0044 is applied to the isolated verification database. API/Web typechecks and production builds, API build, Drizzle consistency and migration application through 0051, Rust formatting, and diff checks passed on 2026-12-05; no tests were run. Tauri only accepts the new quota field; saved subtitle playback is not supported there, and Android has not started. Database, browser text-track, and accessibility behavior remain unverified (ADR 0058).

**Private profile photos:** Web/API source supports explicit image selection, preview, save, replace, and removal; JPEG/PNG/WebP files are normalized in the browser to a centered square PNG, and API upload is bounded to 512 KiB with PNG structure/CRC/dimension checks and a strict metadata-safe chunk allowlist. Tauri account settings load, preview, save, replace, and remove the signed-in account's photo through bounded Rust commands and the in-memory session cookie jar; the API identity is checked before and after each request. Desktop account identity/sidebar, friends, friend search, request rows, conversation and blocked-account lists, direct-message header, messages and search results, room pins, live room voice participants, visible room members, room chat messages and search results now use authenticated profile photos with initials fallback. Avatar requests start only when rows approach the viewport; visible avatars refresh after a photo save/removal, block/unblock, or page return, and object URLs are released on unmount or identity change. The API applies its bilateral block checks for each target read. Files use generated owner-scoped keys under the existing private persistent media volume, with transaction-locked replacement, tombstone cleanup, and active-owner orphan reconciliation. Existing user DTOs are unchanged. Migration 0042 is applied to the isolated verification database. API/Web checks, Rust formatting/offline locked Cargo check, prior five-module desktop photo syntax transpilation, five touched chat TSX syntax transpilation, and diff checks passed for their respective source slices; no tests were run. Browser/Tauri image decoding, full desktop UI typecheck/runtime, PostgreSQL, filesystem, and block-change behavior remain unverified; Android remains open (ADR 0056).

**Private media library:** Web/API source supports owner-scoped resumable uploads in verified 4 MiB chunks, session recovery, cancellation, private listing, original-file downloads with byte ranges, owner-only personal playback for MP4/WebM, and deletion. The local filesystem driver stores generated private paths outside the web root; a five-minute reconciler cleans expired sessions and retries tombstoned-owner cleanup. The API verifies chunk and assembled SHA-256 values and checks MP4/WebM/Matroska container signatures only. Original files remain available as fallback while a separate FFprobe/FFmpeg pipeline generates private HLS renditions and optional JPEG thumbnails. HLS and thumbnail processing are implemented in source under ADR 0062–0064; migrations 0047–0049 are applied to the isolated verification database, while queue, storage, authorization, and playback runtime verification remain open. Room owners can explicitly add their own MP4/WebM assets to a room queue; current room members stream them through authenticated private byte-range routes. Migration 0043 records each room-to-queue-to-asset reference and is applied to the isolated verification database. API/Web typechecks and production builds, Drizzle consistency through 0043, and diff checks passed on 2026-12-05; no tests were run. PostgreSQL and browser behavior remain unverified. The Tauri queue parser keeps the existing response shape, but its WebView player cannot use the Rust session cookie jar; native media streaming and Android are not started. The browser player streams original MP4/WebM files through an authenticated, private no-store byte-range route; other accepted formats remain download-only. Migration 0040 is applied to the isolated verification database. Tauri lists account-owned assets and active resumable uploads, displays reserved storage, and supports deletion/cancellation through authenticated Rust commands. Web and Tauri derive the same stable account/file/content UUIDv8 from a versioned domain, exact filename and size, and ordered 4 MiB part hashes. Both can resume the same session only when its ID matches the selected file; the API recomputes and validates UUIDv8 identity before assembling bytes. Before creating an upload, each UI checks the private library for an exact filename/size/SHA-256 match. Desktop preparation, create, and transfer are bound to the authenticated account; current Web and desktop create requests also send expectedAccountId for an API-side check. Pre-fingerprint sessions with a different ID cannot resume in current clients and must be canceled or expire before re-upload. Lost-response recovery and cross-client resume are source-supported; browser/native/API runtime verification remains open. Native hashing runs off the UI thread. The native Tauri download command and explicit Downloads action are implemented: Rust streams the authenticated original in bounded chunks, checks account identity, byte count and SHA-256, and publishes without overwriting an existing file. Offline locked cargo check and syntax-only TypeScript transpilation passed; the desktop UI typecheck, Windows packaging and runtime remain unverified. Authenticated native library playback and Android are not started. API/web typechecks, Rust formatting, offline locked Cargo metadata, nine-file client syntax-only transpilation, and diff checks passed; no tests were run. Rust cargo check now passes after adding the generated Watch icon; desktop UI typecheck, Windows packaging/runtime, and media upload/database runtime checks remain open. Default Vercel serverless storage is unsuitable; a persistent VPS volume is required for this driver (ADR 0005, ADR 0054).
**Room-message replies:** Web/API and Tauri source support replying to a visible, non-deleted message in the same room. Responses derive a 160-code-point preview under current block visibility; tombstones keep sender/sequence and no excerpt. Browser and Tauri account/room-scoped outboxes persist the target ID through retries; Tauri displays the selected target and reply preview, and validates the returned sender, content, and target. Account export carries the target ID. Migration 0037 is applied to the isolated verification database. API/web checks and builds, Drizzle consistency, Rust formatting, TypeScript syntax transpilation, and diff checks passed; no tests were run. PostgreSQL concurrency/authorization, browser behavior, and Tauri typecheck/native build/runtime remain unverified (ADR 0051).

**Direct-message replies:** Web/API and Tauri source support replies within the authorized friend conversation. The API rejects missing, deleted, cross-conversation, blocked, or otherwise inaccessible targets; each response derives a current 160-code-point preview. Browser and Tauri account/conversation-scoped outboxes preserve reply IDs through retries; the desktop composer shows current context, blocks unavailable targets until cleared, and validates the returned sender, content, and target. Account export includes authored reply references. Migration 0038 is applied to the isolated verification database. API/web checks and builds, Drizzle consistency, Rust formatting, TypeScript syntax transpilation, and diff checks passed; no tests were run. PostgreSQL authorization/concurrency, browser interaction, and Tauri typecheck/native build/runtime remain unverified (ADR 0052).

**Room-message pins:** Room owners can pin or unpin up to 50 same-room, visible, undeleted messages; all current members see pins allowed by current block visibility. The API uses room-first locking, idempotent mutations, and a content-free room invalidation. Message tombstoning removes its pin in the same transaction; ownership transfer and account deletion preserve shared pin records. Web and Tauri controls list pins and refresh on room events, reconnect, and visible recovery; server authorization remains authoritative. Migration 0039 is applied to the isolated verification database. API/web checks and builds, Drizzle consistency, Rust formatting, desktop TypeScript syntax transpilation, and diff checks passed; no tests were run. PostgreSQL authorization/concurrency, browser behavior, and Tauri typecheck/native build/runtime remain unverified; Android controls remain open (ADR 0053).

**Direct-message send/read status:** History pages return the active peer's authorized read sequence, and a content-free `read-position-changed` wake-up refreshes the current thread after the position commits. Web and Tauri show `Sent` after API persistence and change it to `Read` when the peer's sequence reaches the message; deleted peers return no receipt. `Sent` does not mean the peer's device acknowledged delivery. This reuses migration 0029's read-position table and needs no migration. API/web typechecks and builds, Rust formatting, desktop TypeScript syntax transpilation, and diff checks passed; no tests were run. PostgreSQL behavior, browser/Tauri runtime, and multi-instance delivery remain unverified (ADR 0049).

**Tauri room voice audio:** The desktop room screen now has an audio-only LiveKit adapter with explicit join/microphone permission, mute/leave, participant names, remote audio, reconnect state, and autoplay recovery. A focused Rust command uses the existing authenticated cookie jar and validates the room-scoped five-minute token response; the shared contract validates the result in the React client. `livekit-client` 2.26.1 is pinned in the independent desktop lockfile, resolved with lockfile-only install and no package download. Rust formatting, TypeScript syntax transpilation, lockfile consistency, config parsing, and diff checks passed; no tests were run. The desktop build/runtime, LiveKit configuration/connectivity, microphone/WebView behavior, and the scheme-level WSS CSP remain unverified (ADR 0050).

**Tauri room-history transport boundary:** Room-history paging now uses the existing domain client for native IPC and shared page-response validation; the history hook retains cursor orchestration, recovery, pagination and scroll reconciliation. TypeScript syntax transpilation passed for the client, history hook and composer; no tests were run. Desktop typecheck/native build/runtime remain unverified.

**Tauri direct-message validation boundary:** Shared response validators now live in `social/direct_message_validation.rs`, used by the conversation/message commands and message search; registered command handlers remain in their domain modules. Rust formatting and diff checks passed; no tests were run. Desktop compilation/runtime remain unverified.

**Tauri room-message outbox:** Room sends are saved to account/room-scoped IndexedDB before the composer clears. The queue holds at most 20 messages per room and 100 per account; each API send carries a stable client UUID and expected-account ID for idempotent replay. While the app is online and visible, queued messages retry with exponential backoff for up to eight automatic attempts. Pending messages show their state and expose explicit Retry/Remove actions. Rust formatting, syntax-only transpilation of seven touched desktop TypeScript modules, and diff checks passed; no tests were run. Migration 0026 is applied to the isolated verification database; PostgreSQL/browser behavior and desktop typecheck, native build, and runtime remain unverified.

**Room message search:** Web/API search uses PostgreSQL full-text matching with a partial GIN index that excludes deleted tombstones. Current room membership is required; results hide bidirectionally blocked authors and return newest-first pages of 20 (up to 30). The API limits search to 60 requests per user per minute per process, and web results refresh after message changes, new messages, reconnects, and visible-page recovery. API/web typechecks and production builds plus Drizzle consistency passed through migration 0034; Tauri Rust formatting, TypeScript syntax-only transpilation, and diff checks passed; no tests were run. Migration 0034 is applied to the isolated verification database, so PostgreSQL and browser behavior remain unverified. Room and direct-message search now have shared-contract Tauri controls in source. Room search uses explicit submission, strict 20-result cursor pages, and refreshes after room messages, mutations, reconnects, and visible-only 30-second polling; its results clear on room/account changes and unavailable state. Desktop native verification and Android search remain open (ADR 0046, ADR 0047).

**Direct-message search:** Web/API provides conversation-scoped PostgreSQL full-text search with a GIN index, current friendship/block authorization, and newest-first pages of up to 30. Query-bound, conversation-bound cursors prevent cross-search pagination; the API limits each account to 60 searches per minute per process. Search does not advance read positions or clear notifications. Web search refreshes on the selected conversation's content-free wake-up. API/web typechecks, API/web production builds, and Drizzle consistency passed through migration 0035; no tests were run. Migration 0035 is applied to the isolated verification database, so PostgreSQL and browser behavior remain unverified. Tauri conversation search now uses 20-result pages, shared query/response validation, and refreshes on conversation wake-ups and visible polling. Desktop syntax transpilation and Rust formatting passed; full desktop typecheck and native build/runtime remain unverified. Android search remains open (ADR 0047).

**Direct-message edits and deletion:** Web/API now supports author-only edits and confirmed deletion. Edits preserve the sequence and mark `edited_at`; deletes clear content and leave an idempotent tombstone with the original message ID and sequence. Deleted rows are excluded from search and unread counts, and account exports include edit/delete timestamps. Content-free event IDs are reconciled through authorized batch reads; if the bounded SSE bootstrap buffer overflows, web refreshes loaded history in bounded batches. Both accounts must remain active to mutate, so a surviving peer's history after account deletion stays read-only and owned rooms must be transferred first (ADR 0044). API/web typechecks/builds, Drizzle consistency through migration 0036, Rust formatting, and diff checks passed; no tests were run. Migration 0036 is applied to the isolated verification database, and PostgreSQL/browser behavior remains unverified. Tauri now has author-only edit/delete controls and strict transport validation; it reconciles loaded history through authorized batches on account wake-ups and polling. Desktop TypeScript syntax transpilation and Rust formatting passed; desktop TypeScript no-emit, Vite production build, and offline locked Cargo build now pass; Tauri UI/runtime remain unverified. Android remains open (ADR 0048).

**Room message edits and deletion:** Web/API supports author-only edits and deletes. Edits set `edited_at`; deletes clear content and leave a tombstone in the original sequence slot so history order and idempotency IDs remain stable. Deleted messages lose reactions and cannot be edited or reacted to. Room-first transactions recheck membership and authorship, and content-free mutation events reconcile loaded messages through authorized reads and bounded ID batches. Tauri now has author-only edit/delete controls, strict shared-contract validation, content-free mutation-event relay, and loaded-history reconciliation through authorized batches of up to 50 IDs; it removes loaded messages omitted by current block filtering. API/web checks and Drizzle consistency passed through migration 0033; Rust formatting and desktop TypeScript syntax transpilation passed. Migration 0033 is applied to the isolated verification database; PostgreSQL/browser behavior and desktop native build/runtime remain unverified. No tests were run. Aggregated room-mention alerts cannot be retracted for a single message, and delivered push alerts cannot be recalled (ADR 0045).

**Account data export:** Web and Tauri account settings now offer a version 2 JSON export that includes private media-library metadata. The API resolves the owner from the active session and reads allowlisted account data in a read-only repeatable-read transaction. Collectors use bounded, stably ordered pages; limits are 1,000 rows per collection, 10,000 total records, and 12 MiB. Exceeding a limit returns 413 without a partial file. The web proxy uses no-store headers; Tauri keeps the session in Rust, requests up to 12 MiB with a 65-second timeout, validates the full response through the shared contract, then triggers a user-clicked Blob download. Both UIs warn that private messages, uploaded media file details, and media source URLs may be included. API/web typechecks and production builds passed with the version 2 media metadata collection; Tauri Rust formatting, offline locked metadata, and TypeScript syntax-only transpilation of the three changed desktop modules passed. No tests were run; media tables use migration 0040, which is applied to the isolated verification database. PostgreSQL, browser, Tauri typecheck/native build, and WebView download behavior remain unverified (ADR 0043).

**Account deletion:** The web and Tauri account settings screens require the current password and typed `DELETE`. The Tauri client calls a dedicated Rust delete command and, after server success, attempts to clear both account-scoped IndexedDB message outboxes. A process-local guard prevents new queue writes during cleanup; if IndexedDB clearing fails, local drafts may remain after restart, but deleted accounts cannot sign in and the server rejects their sends. The API atomically tombstones the account, anonymizes its profile, removes private account data and sessions, ends room memberships, removes account-scoped invitations/reactions/presence, and deletes uploading and pending unattached message-attachment records and attempts to remove their files after commit while preserving attached shared files; orphan reconciliation handles files left by concurrent or crashed writers. Existing direct-message and room messages, room activity and pins, shared queue/playback, room watchlists, friendships, and blocks remain; direct-message history becomes read-only for the surviving peer. Accounts must transfer owned rooms first. The API now distinguishes that requirement from a concurrent room-membership change, and Tauri shows separate transfer and retry guidance. Migration 0041 also changes shared-content foreign keys to RESTRICT so a physical user delete cannot cascade into shared conversations, authored messages, owned rooms, queues, or room watchlists; the account endpoint continues to tombstone the user. Room/user write paths lock and recheck the tombstone to prevent concurrent joins or private writes from surviving cleanup. The current browser clears its unsent message outboxes; offline drafts on other devices cannot be erased remotely. API typecheck and Drizzle consistency through migration 0041, Rust formatting, offline Cargo metadata, and diff checks passed; the Tauri command and UI/local-cleanup source passed Rust formatting, syntax-only TypeScript transpilation, and diff checks. No tests were run. PostgreSQL/runtime, desktop typecheck/native build and behavior, and LiveKit behavior remain unverified, and in-flight email/push sends cannot be recalled (ADR 0044).

**Tauri player keyboard shortcuts:** The focused playback stage supports owner-only Space/K play/pause and Left/Right five-second seeks; F toggles fullscreen for locally loaded media or a ready official YouTube embed, or exits the active fullscreen stage. Interactive controls are excluded, repeated keys do not repeat actions, and the stage exposes shortcut help to assistive technology. TypeScript syntax-only transpilation and `git diff --check` passed; no tests were run. Desktop typecheck/native build, focus behavior, and accessibility remain unverified.
**Tauri local Picture-in-Picture:** The focused playback toolbar exposes user-started Picture-in-Picture only when the WebView and loaded video report support. Local drift correction against the latest known playback snapshot continues while the app is hidden if that video remains in PiP. TypeScript syntax-only transpilation for four desktop modules and `git diff --check` passed; no tests were run. Tauri WebView support, PiP transitions, focus behavior, and hidden-app synchronization remain unverified.
**Web auth-proxy session-cookie boundary:** Session-cookie forwarding and validation now live in `proxy-cookies.ts`, separate from action and account-response normalization. The existing allowlist and security checks were preserved. Web typecheck, production build, and diff check passed; no tests were run. Browser cookie behavior remains runtime-unverified.
**Desktop HLS.js playback:** Explicitly loaded `.m3u8` URLs now use a focused HLS lifecycle hook; account Data Saver mode is the default, with device-local quality and alternate audio-track controls. WebView/native support, manifests, CORS and switching remain runtime-unverified. Web typecheck/build, ten-module desktop syntax transpilation, frozen offline desktop lock validation, and diff check passed; no tests or package tarballs were downloaded.

**Desktop network-aware HLS quality:** Desktop adaptive/bounded modes now apply the shared 240p/480p cap when `navigator.connection` estimates are available, and disclose the approximate cap and High/fixed overrides. The WebView estimate hook cleans up online/offline/change listeners and sends no telemetry or probes. Web typecheck/build and four-module desktop syntax transpilation passed; no tests or runtime verification were done, and unsupported WebViews remain uncapped (ADR 0030).
**Reusable room invitation workflow split:** Reusable-link creation and redemption now live in separate API services. Creation owns token creation, limits and owner/room checks; redemption owns room-first transactional locking, ban/password/capacity checks, membership changes and invite-use accounting. API typecheck, build and diff checks passed; no tests or migration were run. PostgreSQL authorization and concurrency remain unverified.

**Shared account settings and HLS audio:** API, web, and Tauri now reuse the account-settings DTO and Data Saver mode definition in `packages/contracts/account-settings.ts`; web and desktop also use its strict response reader, and API status writes reuse the shared control-character/length rule after trimming and blank-to-null normalization. The web HLS.js player can select an advertised audio track on this device, separate from synchronized room state; rendition policy is in its own module. API typecheck/build, web typecheck/build, and desktop TypeScript syntax validation passed. HLS playlist switching and native-HLS browser behavior remain unverified.

**Account sessions and desktop watchlist search:** The API exposes a bounded active-session list and same-account revocation of one or all other sessions; web and Tauri account pages use the shared strict contract and preserve the current sign-in. The Tauri personal watchlist filters saved entries by title or hostname without searching URL paths or queries. API typecheck/build, web typecheck/production build, and desktop TypeScript syntax validation passed. Browser interaction, PostgreSQL concurrency, and desktop native build/runtime remain unverified. No database migration or dependency was needed. No tests were added or run.

**Room bans:** Room owners can ban current non-owner members through the web and Tauri UIs, review a paginated ban list, retry LiveKit disconnection, and unban accounts. Ban persistence and membership removal share the room-first transaction; presence and mention state are cleared, and pending targeted invitations are revoked. After commit, local room streams are revoked and LiveKit disconnection is requested outside the database lock. If LiveKit is unavailable, the ban remains saved and the API returns an error; owners can retry from the ban list. Reusable links remain valid for other users, while both invitation join paths recheck the target's ban under the room lock. Ordinary removal remains separate. Migration 0031 is applied to the isolated verification database. API/web typechecks and production builds, Drizzle consistency, Rust formatting, offline Cargo metadata, desktop TypeScript syntax, and diff checks passed; no tests were run. PostgreSQL concurrency, LiveKit provider behavior, browser interaction, and desktop native build/runtime remain unverified; event-stream revocation is process-local and remote streams may remain open until the 30-second membership check (ADR 0042).

**Media storage cost gate:** Added a dated storage-only comparison for Cloudflare R2 Standard and Backblaze B2 at 10% and full use of the proposed 10 GiB account quota. R2 is a provisional stream-heavy candidate because its published Internet egress is free; no provider or deployment is selected. Browser multipart part-signing, private HLS access, worker/API/database costs, and measured traffic remain gates before uploads are implemented ([COSTS.md](COSTS.md), ADR 0005).

**Shared design tokens:** `packages/design-tokens/tokens.json` remains the source of truth for generated CSS, TypeScript, Kotlin (`WatchTokens.kt`), and legacy Dart values. Added the existing gold highlight as a shared accent and corrected undefined accent, text, and error token references across web and desktop styles. Desktop keyboard outlines now use the semantic focus token. Generator consistency and a cross-client shared-token reference scan passed; browser, Tauri, and Android visual appearance remain unverified.

**Web camera device selection:** The camera control now enumerates video inputs without requesting permission, supports explicit device switching, retains a missing selection as unavailable, and serializes camera, device, quality, and recovery operations. Device state, the selector, quality changes, and room previews live in focused modules composed by the camera control. Web typecheck and production build passed; permission prompts, unplug behavior, device switching, and LiveKit/browser runtime remain unverified (ADR 0034).

**Web screen-share quality:** The preview-first share flow now offers Automatic, Extreme Data Saver, Data Saver, Standard, and High capture targets with matching LiveKit bitrate/frame-rate caps. Automatic uses the approximate browser download estimate as a rough upload proxy; requested and actual capture settings are shown separately. Safari 17/iOS 17+ skip display-resolution constraints to avoid the SDK-documented low-resolution bug. The saved account Data Saver mode initializes camera and screen-share profiles; manual room choices override it. Profile choice remains a user action before capture; a separate Share action still publishes the private preview. Web typecheck and production build passed; browser/provider output remains unverified (ADR 0035).

**Current milestone:** Web-first port, room management, and media communications (Phases 2–3). The revised plan uses the OSS Watchparty repository as a baseline where its behavior fits the product requirements, while updating the architecture and replacing the interface. Web/API remains the primary feature path; desktop source work follows stable shared contracts, and Android starts after web/API behavior is stable. The Tauri client already has source for notifications, a searchable command palette, system tray, room settings, member removal and bans, room locking, capacity controls, ownership transfer, reusable invite management, password protection, room activity history, and personal room favorites, but its build/runtime remains unverified. Web/API room reactions, duplicate-safe room and direct-message retries, per-conversation direct-message unread counts and web/API/Tauri direct-message live wake-ups, author-only room and direct-message edits/deletes, indexed room and direct-message search, the web command palette, and web LiveKit audio, camera, preview-first screen sharing with optional audio, and per-participant volume controls are in source; the desktop direct-message retry outbox and unread badges plus Tauri room-reaction controls/transport are also in source; Android has not begun. Migrations 0017–0039 are applied to the isolated verification database. Targeted invitations, owner-editable room information, member removal, room locking, ownership transfer, reusable invitation management, configurable participant limits, optional room passwords, member-visible room activity, and personal room favorites are implemented in web/API source; room activity and favorites also have Tauri UI/transport source. Migrations 0020–0039 cover room locking, capacity, passwords, activity history, personal room favorites, room message reactions, room/direct-message idempotency, local-file playback, direct-message read positions, Web Push subscriptions/outbox, durable room bans, account-deletion tombstones, room-message edits/deletions, search, replies and pins, and direct-message search, edits/deletions and replies. Media-processing events and native OS alerts remain unimplemented. Web Push source is implemented but needs VAPID configuration, migration 0030, and browser/database verification. No milestone completion percentage is claimed.

**Web PWA:** The Next.js app now has standalone install metadata, 192/512 PNG icons generated from the checked-in SVG mark, and production-only service-worker registration. Same-origin page navigations use the network first; only the generic offline document and its icon are cached. Authenticated pages, API responses, messages, and media are never stored by this worker. Web typecheck and production build passed; install prompts and offline behavior still need browser verification on HTTPS or localhost (ADR 0020).

**Web Push:** The notifications page offers explicit browser opt-in and account-scoped subscription status. The API validates allowed HTTPS push-service endpoints, keeps VAPID secrets server-side, and queues generic alerts transactionally with notification writes; the worker rechecks unread state and preferences, coalesces per account/kind/minute, retries with bounds, and prunes stale subscriptions. The browser permission prompt starts only from Enable, and viewing settings does not transfer endpoint ownership. Migration 0030 is applied as part of migrations 0000–0051 in the isolated verification database; VAPID configuration, notification-specific database behavior, provider delivery, and browser behavior remain unverified (ADR 0037).

**Web command palette:** The app-wide palette opens from a visible trigger or Ctrl/Cmd+K, filters existing routes, supports Arrow keys/Enter/Escape, traps focus, and restores it when closed. Web typecheck and production build passed; browser keyboard and assistive-technology behavior remain unverified.

**Web playback action boundary:** Owner playback commands and queue mutations now use a dedicated action hook; snapshot loading, SSE and recovery remain in the controller. Web typecheck and production build passed; API/database behavior remains unverified.

**Tauri Friends contract and state boundary:** Desktop now consumes the shared TypeScript friend profile/book/request validators. Native command calls and response parsing live in a transport client; list loading/polling and relationship mutations live in separate hooks, and the screen imports shared DTO types. The desktop DM workspace also uses the validated friend-book client. Web typecheck and production build passed; desktop React/native compilation remains unavailable because desktop packages are absent.

**Web player picture-in-picture:** Loaded local media now exposes a browser Picture-in-Picture control only when supported, and entry starts from a user action. A focused hook owns browser capability/state, while local drift correction continues against the latest known playback snapshot during hidden-tab PiP. Web typecheck and production build passed; browser support, interaction, and cross-browser synchronization remain unverified.

**Room-message API read/write boundary:** `RoomMessageReadService` now owns cursor handling, page reads, membership and block filtering, and mention-read marking. `RoomMessagesService` owns content validation, rate limiting, room-first message writes, notifications, idempotent replay/race recovery, and event publishing. API typecheck/build passed; PostgreSQL authorization, locking, and persistence remain unverified.

**Web playback keyboard shortcuts:** The focused player supports Space/K synchronized play/pause and five-second seeking for room owners, plus local fullscreen for loaded media. Inputs, buttons, selects, and editable fields keep their normal keyboard behavior; shortcuts do not bypass owner checks. Web typecheck/production build passed; focus, browser, and accessibility behavior remain unverified.

**Room chat typing indicators:** The web composer sends only start/stop state, never draft text; it refreshes active state every 3 seconds, stops after 2.5 seconds idle or on blur/send/disable/unmount, and clears received states after 6 seconds. The API rechecks membership, honors the account presence-visibility toggle, rate-limits 60 updates/account/minute/process, and filters the sender and bidirectionally blocked peers before publishing through the in-memory room event hub. Shared request/event readers are in `packages/contracts/room-messages.ts`. API/web typechecks and builds passed; runtime privacy, timing, and accessibility remain unverified (ADR 0028).

**Tauri room chat typing:** The native composer sends only boolean start/stop state; draft text stays in the WebView and is never passed to Rust. Separate hooks own message history/paging, message sending/draft validation, typing state/expiry, and the cancellable room SSE lifecycle; focused history and indicator components keep `RoomChat` as a composer. Rust uses the authenticated session, validates exact event fields, accepts only bounded SSE `id:` metadata, fences stream events by room/stream ID, stops while hidden, and retries transient failures with capped backoff. Rust formatting, offline Cargo metadata, TypeScript syntax-only transpilation of eight desktop UI modules, and diff checks passed; PostgreSQL authorization, browser/Tauri runtime/accessibility and multi-instance delivery remain unverified (ADR 0040).

**Tauri room message live wake-ups:** The room-events stream now forwards only validated `{latestMessageSequence}` wake-ups with room/stream IDs; the desktop immediately refreshes authorized history through its separate cursor-read hook. Refresh requests queue/coalesce while history or pagination is in flight; the 15-second visible poll remains recovery. The web and Tauri validate the sequence payload, and API idempotent replays still do not publish duplicate wake-ups. API/web typechecks and builds, Rust formatting, offline Cargo metadata, desktop TypeScript syntax, and diff checks passed. PostgreSQL authorization, browser/Tauri runtime and multi-instance delivery remain unverified (ADR 0041).

**Direct-message typing indicators:** Web and Tauri composers send only boolean start/stop updates and display their peer's short-lived SSE state; draft text is neither sent nor stored. Updates and streams recheck conversation membership, friendship, and blocks; broadcasts honor presence visibility and reach only the peer. Both clients refresh active state every 3 seconds, stop after 2.5 seconds idle or on blur/send/disable/hide/conversation change, and expire received states after 6 seconds. Tauri registers an abortable stream task before the SSE handshake, so conversation switches can cancel connection setup; per-stream IDs and generations fence stale events and stop calls. Streams use the authenticated process-memory Rust HTTP client; session credentials never enter the WebView. API/web typechecks/builds and Rust formatting passed; PostgreSQL authorization, block races, SSE recovery, browser timing/accessibility, and desktop compilation/runtime remain unverified. Delivery and rate limiting are process-local (ADR 0029).

**Direct-message unread counts:** Conversation summaries include durable per-user read positions, independent of notification preferences. Authorized history reads advance the position; web and Tauri show accessible capped badges, ignore stale list responses, and reconcile counts after history loads. Migration 0029 is applied to the isolated verification database; PostgreSQL behavior, browser interaction, and desktop compilation/runtime remain unverified (ADR 0031).

**Direct-message live updates:** A new message sends both conversation members a content-free `messages-changed` wake-up after commit; idempotent replays do not emit. The selected-conversation stream rechecks membership, friendship, and blocks every 30 seconds; an authenticated account stream refreshes summaries for messages in any conversation. Web and Tauri use that account stream to refresh authorized conversation summaries and the selected history, with visible-only polling as recovery. Tauri transport, the bounded SSE parser, and account-level lifecycle hook are in separate modules; the desktop subscribes before starting the stream and reconciles after the server confirms connection. API/web checks and Rust formatting plus offline manifest metadata passed; desktop TypeScript/Vite builds and offline locked Cargo build pass; native packaging, browser/Tauri runtime, PostgreSQL, and multi-instance behavior remain unverified (ADR 0039).

**Room connection estimate:** The voice panel shows browser-reported online state, effective network type, estimated downlink/RTT, and the browser's Data Saver preference where available. It clearly labels these as estimates and reports unsupported browsers; it does not probe the network. The HLS.js adaptive-quality cap is documented separately. Web typecheck and production build passed; cross-browser API support and real-network usefulness remain unverified (ADR 0030).

**Network-aware HLS quality:** HLS.js applies conservative browser-estimate caps only when the effective profile is adaptive or bounded (`auto`, `balanced`, `data-saver`, or `extreme`); an account default set to High is uncapped. Caps are 240p for very slow links and 480p for limited links or browser Data Saver. User-selected High quality and fixed renditions override the cap. Native-HLS playback remains browser-managed; no active network probes are used. Audio-only fallback for mixed manifests remains open because HLS.js filters audio-only variants from its quality list and child-playlist switching has not been verified for VOD/live continuity (ADR 0036). Web typecheck and production build passed; browser adaptation, estimates, and source rendition behavior remain unverified (ADR 0030).

**Synchronized local-file playback (web and desktop source):** Owners can select a video and share a bounded sampled fingerprint; each device explicitly selects a matching copy. A shared fingerprint helper keeps the sampling algorithm consistent, and a matched-only object URL is revoked when selection/source changes or the player unmounts. The API stores only the tagged fingerprint, user-entered room title, and authoritative playback state; local files stay out of URL watch history and the remote URL queue. Desktop local matching, subtitles, timeline, and media controls are in source, with its UI split into focused picker, matching hook, media surface, timeline, source-form, action, and queue-transport modules. Migration 0028 is applied to the isolated verification database; Android has not started. API/web typechecks and web production build passed after sharing the fingerprint helper. Desktop TypeScript/native build and browser/database/runtime behavior remain unverified (ADR 0025).

**Web room chat structure:** The chat screen now composes focused history/paging, live SSE recovery, send, reaction, and presentation modules rather than owning those workflows in one component. Web typecheck and production build passed; runtime behavior and accessibility still need browser verification.

**Web room message outbox:** Failed and offline room messages are stored in a bounded IndexedDB outbox scoped to the verified account and room. Sends use stable client UUIDs, retry network/408/425/429/5xx failures sequentially with bounded backoff, and remove an entry only after validating the server acknowledgement. Users can retry or remove messages that need attention. The API rechecks current membership and expected account identity; same-key/same-content retries return the original message without a new sequence, duplicate mention alert, or SSE wake-up; reused keys with different content return 409. Migration 0026 is applied to the isolated verification database. API/web typecheck and builds plus Drizzle consistency passed; browser IndexedDB behavior and PostgreSQL concurrency/authorization remain unverified (ADR 0022).

**Web direct-message outbox:** Pending DMs use a bounded IndexedDB queue scoped to the verified account and conversation, with stable client UUIDs, expected-account checks, sequential retries, and explicit retry/remove actions. The API rechecks friendship and block status on each send; same-key/same-content retries return the original message without allocating a sequence or duplicating its notification, while changed content returns a specific 409. The Next.js proxy exposes only allowlisted conflict messages. Migration 0027 is applied to the isolated verification database. API/web typechecks and builds plus Drizzle consistency passed; PostgreSQL concurrency, browser storage, and retry behavior remain unverified (ADR 0023).

**Desktop direct-message outbox:** Tauri now queues unsent direct messages in bounded IndexedDB storage scoped to the current account and conversation, forwards a stable client UUID and expected account UUID through the native command, retries transient failures sequentially with bounded backoff, and provides retry/remove actions. Queue persistence, retry coordination, and presentation are separate modules. `cargo fmt --check` and `git diff --check` passed; desktop UI/native typecheck/build and Tauri WebView storage/retry behavior remain unverified. Android outbox work remains open (ADR 0023).

**Desktop room reactions:** Tauri now loads aggregate reactions for messages near the chat viewport, supports optimistic add/remove controls through the shared contract, and recovers with visible-page polling every 60 seconds. Reads are batched at 50 IDs and UI controls wait for their initial response. Rust formatting and diff checks passed; desktop TypeScript no-emit, Vite production, and offline locked Cargo builds pass; WebView/runtime behavior remains unverified (ADR 0019). Android reactions remain open.

**Desktop playback responsibility boundary:** Tauri Rust keeps playback snapshot/control commands separate from queue CRUD/advance commands. The desktop UI now keeps revision/sync state, URL source form state, queue transport/validation, room actions, local-file matching, media presentation, timeline, and subtitles in focused modules. `git diff --check`, web typecheck/build, and API typecheck passed for the cross-client contract change; desktop TypeScript no-emit, Vite production, and offline locked Cargo builds pass; native runtime remains unverified; Rust source cargo check now passes.

**Desktop room workflow responsibility boundary:** `useDesktopRooms` now composes focused hooks for short-lived invite creation/copy and owner member-removal/room-lock actions. Room list/detail/create/leave state, view navigation, metadata projection, and existing capacity/password/ownership/favorite hooks keep their current public return shape. Syntax-only TypeScript transpilation and `git diff --check` passed; desktop module/type checking and runtime remain unavailable without the desktop packages.

**Desktop subtitles:** Tauri now accepts local SRT/VTT files for media loaded on this device, with show/hide, text size, and high-contrast controls inside the cinema stage. Object URLs are revoked and track state resets when media changes or the player unmounts. Web typecheck/build and diff checks passed; desktop TypeScript no-emit, Vite production, and offline locked Cargo builds pass; WebView text-track behavior remains unverified. Android subtitle work remains open (ADR 0021).

**Room voice foundation:** Web rooms now compose a LiveKit audio panel with user-initiated join, microphone mute/leave, remote audio, participant labels, reconnect states, autoplay recovery, and input/output selection where supported. Participant roster and remote audio track listener registration now live in a focused adapter; `useRoomAudio` keeps room and microphone lifecycle state and preserves its public return shape. Web typecheck and production build passed on 2026-12-05; voice runtime remains unverified. The optional push-to-talk mode starts muted, uses press/release for pointer input and click-to-toggle for keyboard/assistive activation, and mutes on cancellation, focus loss, hidden document, and unmount. Microphone commands serialize and settle on the latest request; a failed mute reports the actual still-on state (ADR 0033). A separate opt-in camera control requests browser permission on click and renders local and subscribed room-member tracks. Camera quality has Automatic, Data saver, Standard, and High capture profiles; Automatic uses an approximate browser download estimate as a proxy for outgoing capacity, with a four-second settle delay, and users can override it. Profile changes are serialized; a failed restart turns the camera off and reports retry guidance. Profiles request capture limits and do not promise upload bandwidth or exact output (ADR 0032). The web camera also has an off-by-default room-session option that turns off an active camera after a supported estimate remains very poor for 15 seconds; it never turns the camera on automatically (ADR 0038). Screen sharing captures a private local preview and publishes video plus optional screen/tab audio only after a separate Share action; local capture/publish cleanup and remote screen-track subscriptions now live in separate feature hooks. Audio capture is opt-in and depends on browser and selected-source support. Device enumeration, selection, playback recovery, and per-participant remote volume state live in focused modules separate from the room panel and connection lifecycle. The same-origin token proxy and shared `packages/contracts/room-livekit.ts` validator keep transport and token validation separate. The API uses focused configuration, token-issuance, and participant-admin services; it checks membership per token request and issues five-minute grants limited to microphone, camera, and screen-share video/audio sources; camera capture still requires a separate user click and browser permission, while keeping the API key and secret server-side. LiveKit JS SDKs are pinned. API build, web typecheck and production build, and diff checks passed; no provider is configured or provisioned, so token issuance, network connectivity, permissions, device switching, autoplay recovery, push-to-talk behavior, camera capture, quality and automatic-shutoff behavior, screen/tab audio capture, participant volume behavior, and browser behavior remain unverified. Room leave and owner removal request participant revocation before membership deletion; configured admin-call failures roll back membership changes. With all LiveKit variables unset, the API skips this RPC, so operators must retain credentials while calls could be active. E2EE, account multi-device identity, and runtime audio/video/screen-share/removal behavior remain open (ADR 0024, ADR 0032, ADR 0033, issue LK-001).

**Voice activity indicators:** Web and Tauri label active local and remote participants “Speaking” from LiveKit `ActiveSpeakersChanged` events. Activity stays client-local and clears on reconnect, disconnection, leave, and room change. Web checks passed; Desktop TypeScript and Vite production build passed on 2026-12-20. No tests or runtime verification were run.

**API auth responsibility boundary:** Registration/email verification now use `AccountRegistrationService`; login/session operations remain in `AuthService`, and both share a public-user query helper. API typecheck and build passed. Auth flows have not been runtime-verified.

**API social responsibility boundary:** Friend-request sending, acceptance, and cancellation live in `FriendRequestsService`; the friends-list read model and friend removal live in `FriendshipsService`; exact-username lookup uses a focused `FriendSearchController` and `FriendSearchService`. Search requires a verified session, limits results to one public profile, filters self, existing friendships, pending requests, and bidirectional blocks, and is rate-limited to 30 valid searches per account per minute per API process. API typecheck and build passed; PostgreSQL authorization and privacy filtering remain unverified.

**Web Friends responsibility boundary:** `useFriendsBook` composes separate `useFriendList` polling/load state and `useFriendActions` request/mutation workflows. The Friends page composes that state with `FriendSearchForm`/`useFriendSearch`, `FriendsDirectory`, and `FriendRequestsSection`; friend-specific styling lives in a feature CSS module, and block state/controls remain in block modules. Exact-handle lookup uses the shared `packages/contracts/friends.ts` contract and same-origin friends proxy; route mapping/body parsing and request/response validation are separate modules, and the shared friend-book contract retains status/presence fields in the proxy response. Web typecheck and production build passed; browser interaction and accessibility remain unverified.

**Desktop Friends exact search and UI boundaries:** Tauri now calls the authenticated exact-username endpoint through a focused Rust command/response validator and the existing in-memory session transport. The Friends screen composes separate search state/form, directory, and request presentation modules. `cargo fmt --check` passed; desktop TypeScript no-emit, Vite production, and offline locked Cargo builds pass; database and runtime behavior remain unverified.

**Web subtitles:** The room player accepts local SRT and VTT files per device, converts SRT timestamps to WebVTT in the browser, and exposes show/hide, text size, and high-contrast controls. Files are limited to 5 MiB, never uploaded, and cleared when the room media item changes or the player unmounts. Browser text-track and accessibility behavior remain unverified (ADR 0021). The converter, size limit, and settings types now live in the shared `packages/contracts/subtitles.ts` module.

**Shared direct-message contract:** Web DTOs, request validation, and response validators live in `packages/contracts/direct-messages.ts`; web transport is separate, and the Tauri TypeScript UI imports the same message/conversation/page types while keeping its friend-status projection local. Rust continues to validate API responses in its native transport module (ADR 0003). Optional client-message and expected-account UUIDs support safe retries from web and Tauri. The native send command forwards both UUIDs; desktop compile/runtime remain unavailable.

**Desktop direct-message structure:** `useDesktopMessages` composes separate workspace/conversation, thread history/polling, send, and bounded IndexedDB outbox modules; pending-message presentation is separate. Rust keeps request validation and command registration at the native boundary. `git diff --check` passed; desktop TypeScript no-emit, Vite production, and offline locked Cargo builds pass; Tauri runtime remains unverified.

**Optional room passwords:** Owners can set, change, or remove a room password in web/API/Tauri source. Reusable and targeted invitation joins require it for new members while current members retain access. The API stores a versioned scrypt verifier, returns only `passwordProtected`, and limits failed checks per account and room. Migration 0022 is applied to the isolated verification database; PostgreSQL, browser, and desktop runtime behavior remain unverified (ADR 0016).

**Room activity history:** Current room members can browse recent membership, access, and settings events in web/API/Tauri source. Each source change and event share a transaction; event pages use a room-bound sequence cursor, current membership is checked on every request, and at most 500 events are retained per room. A shared TypeScript contract is in `packages/contracts/room-activity.ts`; event records exclude message text, passwords, media URLs, and invitation credentials. Migration 0023 is applied to the isolated verification database. API/web source checks and Rust formatting passed; PostgreSQL, browser, and desktop runtime/build behavior remain unverified (ADR 0017).

**Personal room favorites:** Each member can privately favorite rooms in web/API/Tauri source. Favorites sort before other rooms; the caller's favorite state is included only in their own room summaries. A shared TypeScript summary contract lives in `packages/contracts/room-summary.ts`; migration 0024 is applied to the isolated verification database. API/web checks, Drizzle consistency, Rust formatting, and offline Cargo metadata passed; database persistence, browser interaction, and desktop build/runtime remain unverified (ADR 0018).

**Room chat reactions:** Current room members can add or remove one of six emoji reactions per message. The API returns anonymous aggregate counts from current room members and the caller's own selection; pairwise blocks filter both hidden message authors and reactors. The API has a focused reaction controller, validator and service; the web proxy, shared `packages/contracts/room-reactions.ts` contract, state/recovery hook, and accessible presentation component are separate modules. The web uses room SSE wake-ups and visible-page recovery polling. Migration 0025 is applied to the isolated verification database. API/web typecheck and production builds, Drizzle consistency, and diff checks passed; PostgreSQL and browser behavior remain unverified. Tauri reaction UI and transport are now in source; native build/runtime remain unverified and Android UI has not started (ADR 0019).

**Room capacity:** Owners can set each room's participant limit from 2 through 50 in web/API and desktop source. Room lists and detail views show current membership against the limit. Both reusable and targeted invitation joins enforce the configured value while holding the room lock; capacity cannot be reduced below current membership. Migration 0021 is applied to the isolated verification database. API typecheck/build and Drizzle consistency, web typecheck/production build, Rust formatting and offline manifest metadata, and diff checks passed; PostgreSQL, browser and desktop runtime behavior remain unverified (ADR 0015).

**Product status:** The Next.js app includes account registration/sign-in/email verification/password reset, username/display-name editing, private room creation/invites, owner-editable room names and descriptions, owner-only member removal and owner-managed room bans, owner-controlled room locking and ownership transfer, member-visible room activity history, room chat with paginated plain-text history, emoji reactions, SSE wake-ups, and an account-scoped offline/retry outbox, exact-username friend lookup, friends and room/member presence, presence privacy settings, private custom statuses, mutual-friend direct messages with content-free live wake-ups for active history and sidebar summaries, blocking controls, shared web success toasts for Friends/block actions, personal and shared room watchlists, and private watch history. Web and Tauri history views list private account-owned URLs/progress and offer remove/clear controls. Both clients record only while media is loaded into that device's local player and metadata is available; shared room playback alone does not create history. They save progress periodically and on pause/end, on a best-effort basis; recording errors do not interrupt playback. The API cannot independently prove that a user action occurred. It never fetches or relays source URLs, which may contain sensitive query values; POST is limited to 360 writes per account per hour per API process (process-local). Password reset uses a one-time hashed challenge and revokes active sessions; the reset page and API are in source. Configured Resend mail is queued asynchronously in PostgreSQL; one-time email tokens are encrypted with AES-256-GCM using `AUTH_OUTBOX_ENCRYPTION_KEY`, with bounded retries. Public email responses use the same generic message and a 250 ms minimum duration, but timing distributions and email delivery have not been runtime-verified. Migrations 0014–0030 for the outbox, watch history, notifications, room permissions and history, local-file playback, direct-message read positions, and Web Push subscriptions/outbox have since been applied only to the isolated verification database. Web room chat uses content-free SSE wake-ups with 60-second recovery polling; Tauri room chat now uses the same wake-ups with 15-second recovery polling; direct messages use content-free SSE wake-ups, visible-only cursor/list polling recovery, and bounded IndexedDB retry outboxes in web and Tauri source. Custom status is shared only with friends and current room members while presence sharing is enabled. Blocking removes friendships and pending requests, prevents future requests and direct messages, and hides blocked peers' presence and room chat while leaving shared-room membership intact. Web playback and queue controls are in source, including consent before loading shared media on the local device, a browser fullscreen cinema mode, and direct HLS `.m3u8` playback using a dynamically loaded HLS client when native HLS is unavailable. HLS sources must permit browser cross-origin requests. The personal watchlist is private to the signed-in account; opening a URL requires an explicit click, and the server never fetches media. Watchlist links are member-visible; members add and remove their own items, owners can remove any item and add playable media links to the playback queue, and media is never loaded automatically. The NestJS/Fastify API enforces account, social, room, chat and reaction, watchlist, history, playback and queue permissions. This is a single-instance foundation; shared Redis presence/rate limiting and cross-instance events are not connected. The independent Tauri client includes account/profile/room flows and an owner-editable room settings panel, a targeted room-invitation inbox with accept/decline, a notification feed/settings screen, a searchable keyboard-operated command palette, a system tray with show/hide/quit and close-to-tray behavior, a Friends screen with exact-username server lookup and local filtering of the loaded list, send/cancel/accept/decline request actions, friend removal, and API-provided presence/status subject to privacy, selected-room chat, direct messaging, presence privacy, custom-status editing/display, shared Data Saver settings, blocking, owner-controlled playback/queue with fullscreen cinema mode for local video and official YouTube embeds, watchlists, private history list/record/remove/clear, and a password-reset email request from sign-in through narrow Rust HTTP commands. Exact-username lookup is in web/API/Tauri source; server filtering and Tauri runtime remain unverified; reset completion remains on the web reset page. Personal source URLs can be requested in the system browser only by an explicit action after native URL validation. Media loads only after local user action. Desktop cinema mode is an explicit fullscreen action for locally loaded media or a ready YouTube embed and does not trigger media loading. Its cookie jar stays in process memory. API typecheck/build, Drizzle migration consistency through 0020, web typecheck/production build, Rust formatting, offline Cargo manifest/lock metadata, and `git diff --check` passed on 2026-12-01 after adding owner member removal and room locking. The playback event lifecycle extraction also passed web typecheck/build. Desktop UI/native build and runtime remain unverified; the Tauri reset-request, Friends, cinema, notification, command-palette UI, room settings, room lock/member/capacity controls, and system tray have not been compiled or run. A Tauri `Cargo.lock` is present and `cargo metadata --offline --locked --no-deps` passes; React dependencies are installed and desktop TypeScript no-emit checking passes, while the Vite build still needs the Windows Rolldown binding; the Rust crate cache supports offline Cargo checking. At the 2026-12-01 checkpoint, PostgreSQL migrations had not been applied because Docker was unavailable; current isolated-database application does not verify feature behavior. Browser and desktop runtime behavior remain unverified. Android is not started.

**Notifications:** The API persists grouped rows for pending friend requests, direct-message conversations, room mentions, and targeted room invitations. A room-mention row is grouped by room ID and stores the latest actor and unread mention count, never message text. Friend-request alerts clear when requests are accepted, declined, cancelled, removed, or blocked; DM alerts clear when the conversation is opened and are deleted for both users when friendship is removed or blocked. Per-user friend-request, DM, room-mention, and room-invitation preferences default to enabled. The web and Tauri feeds support read/read-all, category preferences, unread nav badges, and visible-only 30-second polling. Opening room chat marks that room's mention alert read; leaving the room clears it. Accepting or declining a room invitation resolves its alert, and blocking either participant revokes their pending invitations. Tauri UI and Rust command source compile; the desktop Vite and offline Cargo builds pass, but Tauri runtime remains unverified. Migrations 0018 and 0030 are applied to the isolated verification database. Targeted room invitations are in web/API/Tauri source. Generic Web Push is in web/API source: browser subscription ownership is checked without page-load transfer, explicit Enable links the current account, and a transactional outbox coalesces generic alerts by account, kind, and minute. Web notification feedback uses persistent screen-reader live regions; browser and screen-reader behavior remains runtime-unverified. API/web typechecks, production builds, and Drizzle consistency passed; VAPID delivery, PostgreSQL authorization, and browser permission behavior remain unverified. Native OS alerts and media-processing notifications remain future work.

**Optional metadata discovery:** The web page offers trending movies/TV, search, details, cast, ratings, genres, dates, and official YouTube trailers through an authenticated API proxy. The token is server-only and optional. Saved TMDB catalog URLs are explicitly labeled as metadata-only in both watchlists; the room queue UI omits them and the API rejects them as playback inputs. The provider's live behavior, credited logo asset, and browser UI are not verified. TMDB's developer API is noncommercial; commercial use requires a license. See [ADR 0008](decisions/0008-optional-tmdb-discovery.md).

**HLS quality controls:** Account settings store the shared Data Saver mode (`auto`, `high`, `balanced`, `data-saver`, or `extreme`) in PostgreSQL; the web player reads it before an HLS playlist, and new room camera/screen-share captures use it as their default with room-local overrides. Desktop account settings can edit the shared mode, but desktop playback does not apply it yet. If a source has no rendition within a target, the lowest available rendition is used. Native-HLS browsers manage quality themselves; Android controls are future work. Migration 0013 is applied to the isolated verification database.

**Room workspace UI (web):** Every header uses the icon-only page search; room routes use one line with back link, room name and member meta, page search, app-wide network indicator and profile, hiding the global top bar. Right-clicking a chat message or using its actions button opens a portaled context menu with emoji reactions, reply, owner pin/unpin, author edit/delete and copy; inline edit/delete confirmation and active reaction chips remain, and the portal targets the fullscreen element. Fullscreen/theater targets the room workspace so chat stays beside the player, with a native-video fallback, an Escape-dismissible in-page theater fallback, F toggling outside text fields, and a drag/keyboard-resizable chat separator that starts at the default width. The playback title and sync state overlay the player so its top aligns with the chat column; quality, audio-track and subtitle controls open in an in-player settings panel. The call toolbar has one Join control (microphone on), a consistently styled Cancel while joining, and named in-call controls; leaving or joining a call no longer remounts the player. Participants and call settings moved to a Call tab beside Chat that appears while a call starts or is active and opens automatically for camera/screen previews. A People tab lists current members with presence and refreshes room details in the background. The virtual browser renders in the player stage through a Player/Virtual browser switch, and selecting a local file and sharing its fingerprint closes the source dialog. A Wi-Fi-style browser estimate indicator with a hover/click details popover sits in the app header and keeps the approximate-hint disclaimer. The room stage also has a Call media view that lists local and remote camera/screen tiles with host-first ordering, grid or focused single-tile layouts, per-participant mute toggles and native tile fullscreen; host camera/screen sharing and local shares open it automatically. Non-owner clients poll the new member-checked `GET /rooms/:id/call-state` LiveKit participant endpoint every three seconds and auto-join when the host is in the call, leaving when the host leaves; the host sees Start call. Microphone failures keep the call connected muted with a recoverable Try microphone again prompt, with matching camera retry prompts. Web/API typechecks and production builds passed on 2026-12-21; no tests ran, and browser, LiveKit, fullscreen, clipboard and shared-browser runtime behavior remain unverified.

**Current task:** Continue implementing the web-first roadmap while splitting mixed-responsibility API, web and desktop code. Account profile/settings routes live in a focused API controller; registration/email verification and login/session handling now use separate API services with shared public-user shaping. Account validation and shared request parsing have their own modules. Optional TMDB discovery has separate API contracts/client/mapper/service/controller and web contracts/client/proxy/search/detail/save components. Playback validation rejects TMDB catalog URLs while keeping those links available to watchlists. Account settings, password recovery, room messages, email transport and private watch history have focused API services; direct-message content/cursor validation and shared auth validation are separate from transaction and permission logic. Web account profile, presence, custom status and playback preferences now have separate components; room chat separates state/polling from its view and splits outbox persistence, account/retry coordination, pending-message presentation, and composer submission into focused modules; direct messages separate account/conversation event transports, typing state, history, compose, outbox, conversation-list, and thread presentation workflows. The web live-event hooks validate content-free wake-ups and prompt authorized history or summary refreshes; periodic recovery remains. The room and auth API proxies keep request parsing separate from response shaping. Bearer-link and recipient-targeted room invitations use separate focused services/controllers; targeted invitation state is separate from the existing reusable-link flow. The auth email outbox and AES-GCM token handling are separate API modules; its design and key-rotation limitations are documented in [ADR 0006](decisions/0006-encrypted-account-email-outbox.md). Watch-history contracts, API handling, client transport, web page/playback hook, and Tauri page/native commands/local-player recorder are in focused modules; privacy and retention choices are documented in [ADR 0007](decisions/0007-private-watch-history.md). Desktop messages separate workspace state from the sidebar and share message contracts/utilities; the retry outbox separates IndexedDB persistence, retry state, and pending-message presentation. Tauri shared validation and playback settings are separate from API transport/state and command registration; API origin commands and bounded HTTP transport now have separate Rust modules. Tauri room chat and invitation commands now live in domain modules, the Friends screen composes a focused exact-search hook/form, directory, and request presentation while list and request transport stay in feature hooks, and the room editor uses a dedicated command module and settings panel. Desktop messages now compose a focused state/transport hook with the sidebar and thread views. API direct-message event streams, conversation access, typing posts, and message writes use separate modules. API playback SSE lifecycle has a dedicated controller, while the Next.js proxy and client share direct-message contracts. Web blocked-account state, mutations and presentation are separate from the Friends composer. Playback uses separate controller/device hooks and focused player/source/queue views; a dedicated web hook now owns room playback EventSource lifecycle, event decoding and visibility cleanup, while the controller retains response validation and recovery polling; stylesheets are ordered feature files. Review remaining source files near the 500-line prompt in [AGENTS.md](../AGENTS.md) and split only distinct responsibilities. The Web/API private upload slice uses resumable chunks and a persistent local filesystem driver; migration 0040 is applied to the isolated verification database. Tauri source now adds native file-drop uploads with bounded chunks, session resume, per-part verification, and progress. Verify desktop transfer behavior and the Web/API storage slice on a persistent host, then measure storage costs before adding media processing. Validate migrations and account/friend/block/presence/room/chat/password-reset/custom-status/watchlist/history/playback behavior against PostgreSQL when Docker is available. Keep desktop dependency resolution within the user's small-download limit.

**Modularity update:** Drizzle declarations are split into identity, auth, social, notifications, rooms, watchlists/history, and playback modules behind a compatibility barrel. Notifications, targeted room invitations, and room metadata keep API contracts, validation, persistence, controllers, web proxies/clients/inboxes/preferences/editors, and Tauri command/feed/inbox/settings modules in focused feature files. The desktop command palette and Tauri system tray are separate from the authenticated workspace and Rust command registration. Tauri media-upload API orchestration is separate from local dropped-file authorization, reading, and hashing. Web playback separates EventSource setup, event decoding, visibility handling, and cleanup from playback commands and state acceptance. The web direct-message screen composes separate hooks for conversation list/polling, thread history/paging, compose, outbox retry, and blocking cleanup; room-detail loading, presence, invite-link creation/copy, and leave behavior also use focused hooks. Web media-library upload preparation delegates exact session resolution and completed-upload recovery to a focused resolver; the hook retains transfer and cancellation.

**Direct-message live updates:** The web account and selected-conversation event transports are separate from typing state and history presentation. API stream lifecycle, conversation authorization, event subscription, and durable message writes remain in focused modules. Event payloads carry only the conversation ID; history and conversation summaries are fetched through authenticated endpoints.

**Room member management:** API room lifecycle, reusable invite links, messages, metadata, and member-management HTTP routes now have separate controllers. Room removal is implemented in a focused transactional service and owner-only web/Tauri member-list controls. It clears matching room presence and mention alerts, revokes pending targeted invitations and live room-event subscriptions, preserves chat history, and does not invalidate active reusable invite links or prevent rejoining. See [ADR 0011](decisions/0011-room-member-removal.md). API/web source checks, migration consistency, Rust formatting, offline Cargo metadata, and diff formatting passed on 2026-12-01; no tests ran, and database/browser/desktop runtime behavior remains unverified.

**Room access locking:** A focused API service and controller persist owner lock changes; reusable-link and targeted-invitation creation and join paths honor the room lock inside their room-first transactions. Web and Tauri show the state to current members, expose controls only to owners, and pause reusable invitation creation while locked. Pending targeted invitations tell invitees the room is locked and keep Accept disabled while allowing Decline. Current members retain access, and existing invitations remain usable after unlock. Migration 0020 is applied to the isolated verification database; authorization, PostgreSQL behavior, browser interaction, and desktop build/runtime remain unverified (ADR 0012).

**Room ownership transfer:** Authenticated owner-only `PATCH /rooms/:id/owner` atomically changes the room owner and membership roles, leaves the previous owner as a member, and preserves the room state. Web and Tauri offer a current-member picker with a separate confirmation step. The 20-owned-room limit remains enforced. API/web source checks passed; Rust formatting and diff checks pass for the desktop slice, while PostgreSQL concurrency, browser interaction and the uncompiled desktop UI remain unverified (ADR 0013).

**Reusable invitation management:** Owners can list active reusable-link metadata and revoke active links through focused API endpoints and confirmed web/Tauri panels. The response never includes bearer tokens or hashes; revoke remains available while the room is locked. Tauri clears the locally displayed create-link URL if that same invite is revoked. No migration is required because `room_invites.revoked_at` already exists. API/web checks, Rust formatting and diff checks passed; database, browser and desktop runtime behavior remain unverified (ADR 0014).

**Room and client module boundaries:** API playback snapshot work and ordered queue CRUD use separate controllers and services with shared room authorization/query helpers. Targeted room invitations now keep issue/inbox workflows separate from recipient accept/decline and room-join transactions; routes and transactional behavior are unchanged. Web room request transport, room/member/invitation contracts, playback/queue validation, room-detail snapshot updates, and room-watchlist loading/form/item workflows are focused modules separate from screen composition. The desktop app composes `useDesktopSession`, and `RoomChat` composes `useDesktopRoomChat`; the direct-message screen also uses a dedicated state/transport hook with sidebar and thread views. Desktop TypeScript no-emit and Vite production builds pass, and offline locked Cargo build passes; native packaging/runtime remain unverified.

**Pending:** Verify async upload finalization and recovery with PostgreSQL and a persistent media volume and validate metadata probing and private HLS processing with PostgreSQL, Redis, and Docker; the API/Web/Tauri code paths are implemented and source checks pass. Verify authorization and behavior for existing features, including private profile-photo ownership, room-media share revocation, block visibility, storage reconciliation and account-deletion cleanup; room and direct-message reply authorization, room pin ownership/block/deletion behavior, private media quota/session/upload integrity, subtitle quota/storage and room-sidecar permissions, tombstone/block preview behavior, outbox replay and export fidelity, and database-backed room activity, accounts, email verification, password reset/session revocation and outbox behavior, friends, blocks, presence, Data Saver settings, rooms, owner-only member removal and ban cleanup, chat and reaction authorization/block filtering, room and direct-message search indexes/authorization/block filtering and pagination, plus room tombstone filtering, duplicate room/DM replay, conflict and account-switch behavior, direct-message authorization, unread-count/read-position accuracy, and web outbox recovery, notification grouping/preferences/read state, room-mention filtering/clear behavior, room lock permissions and join blocking, capacity authorization/concurrency and full-room invitation joins, password authorization/hash verification/join behavior, owner-transfer concurrency, reusable-invitation listing/revocation, targeted room-invitation permissions/expiry/block cleanup, and Tauri notification, direct-message typing stream, system tray, command-palette, and account-deletion UI compilation/runtime, profile edits, custom statuses, watchlists, history and playback; verify history recording, progress updates, per-user deletion/clear and privacy in PostgreSQL and the browser; verify Tauri friend list filtering, request actions, removals, and privacy-controlled presence/status in the desktop runtime; verify Tauri file-drop upload/resume/progress/cancel and API resumable uploads, quota reservation races, cancellation/expiry, range downloads, local-volume permissions, account deletion cleanup and storage reconciliation on a persistent host; verify Resend delivery and collect runtime timing distributions for known and unknown addresses; verify LiveKit token membership and grants, configure a reachable service, check web microphone permissions/audio/reconnect in a browser, and disconnect participants on room leave/removal; apply migration 0030 and verify Web Push subscription ownership and delivery with VAPID configured, plus chat push/reconnect behavior; build/verify desktop when dependencies are available; then start Android after API behavior is stable. Discovery now has Web/API and Desktop source; a configured TMDB token and live provider/Web/Tauri/logo verification remain outstanding; confirm licensing before commercial use. HLS/transcoding and private thumbnails for uploaded assets are implemented in source but runtime verification remains open (ADR 0063–0064); native room-media streaming, native OS alerts, and safe optional browser infrastructure remain open; basic metadata probing is source-only and unverified; Web Push source is implemented but not configured or runtime-verified; web camera and preview-first screen-share controls, optional screen audio, and remote participant volume controls need browser/provider verification. See [issues](ISSUES.md), [remaining](REMAINING.md), and [next steps](NEXT_STEPS.md).

**Current verification status:** Docker Compose has PostgreSQL 17.12 healthy on `127.0.0.1:5432` and Redis 7.4.12 healthy on `127.0.0.1:6379`; application integration remains unverified. On 2026-12-20 the Web typecheck and production build passed, and no tests were run. Desktop packages use the independent frozen lockfile and its TypeScript no-emit check passes; the desktop Vite production build now passes after the locked Windows binding was restored and pnpm's generated install state was refreshed. The latest desktop Vite build emits a 438.00 KB entry bundle (122.50 KB gzip), with LiveKit (570.17 KB) and HLS (578.07 KB) asynchronous chunks; it reports the existing large-chunk warning, and startup timing was not benchmarked. The Rust crate also passes `cargo build --locked --offline`; native Tauri packaging and runtime remain unverified. Accessibility follow-ups improved the subtitle file picker focus ring, notification checkbox names, room and targeted invitation status announcements, and room-transfer deletion guidance; browser and screen-reader behavior remain unverified. Android switched to Native Kotlin + Jetpack Compose (ADR 0110) and is being initialized in `apps/android`. Turbo availability has not been rechecked. Live email delivery still requires Resend and outbox encryption configuration; local manual verification and password reset links are available only with the explicit development setting and bypass the outbox. The generic response and 250 ms floor are implemented in source, but runtime/statistical timing verification remains open. See [issues](ISSUES.md) and [blockers](BLOCKERS.md).

**Checks:** Historical API/Web builds, API build, Drizzle consistency, Rust formatting, and offline locked Cargo checks are recorded above with their dates. On 2026-12-19 the Web typecheck passed. The independent desktop dependency install completed without changing its lockfile; desktop TypeScript and Vite production builds plus offline locked Cargo build passed on 2026-12-20 after restoring the locked Windows binding; Tauri packaging and runtime remain unverified. No tests were run. PostgreSQL runtime, profile-photo browser/storage/block behavior, upload/browser interaction/accessibility, local-filesystem deployment behavior, LiveKit, desktop native packaging/runtime, Android runtime, migration application, media-provider, Docker service behavior after startup, CI, and cross-instance event delivery remain unverified.

**Latest relevant commit:** See `git log -1` for the latest committed milestone; this file is maintained in the same commit as its changes.

**Interface cleanup:** Applied deslop, deslop-ui and unslop-ui in sequence. Simplified shared validation, removed redundant Web and Desktop copy and decoration, added shared loading states, and prevented the command palette from opening over a dialog. Web, API and Desktop TypeScript checks passed. Visual and assistive-technology review remains manual.

**Player-stage media directories:** Web and desktop open Internet Archive and IPTV browsing in the player area. Archive shows curated films immediately while live results load, and retains them on request failure. Web preserves add-to-queue intent when browsing. Provider availability, stream playback and desktop runtime remain unverified.

**In-stage catalog follow-up:** Web, desktop and Android open Archive and IPTV directories in the room stage. Catalogs show curated selections while fetching live results and retain recommendations on provider errors. Android selection now loads and plays the chosen media. Web and desktop shared links display in a sandboxed stage frame with an external fallback for sites that disallow embedding. France 24 English and DW News HLS endpoints returned HTTP 200 to HEAD requests during development. Playback, CORS and device behavior remain unverified.

**YouTube player recovery:** When an eligible video’s synchronization API fails to load, Web offers an explicit device-only provider embed and a link to YouTube. Room synchronization is unavailable in this mode. Web typecheck and production build passed. The in-app browser displayed a blank provider frame, so actual embedded playback remains unverified.

**Web file and attribution follow-up:** Web local-file picker reopening now restores the selected filename as the default room title, including queue adds. The TMDB attribution and logo live in Terms. Web production build passed.

**Themed local video controls:** Web private library playback and the streaming guide now use shared themed play, seek, volume, speed and fullscreen controls. Provider YouTube controls remain available through the explicit preference and device-only fallback. Browser interaction with the new controls remains unverified.

**Web local-file matching:** The picker shows the room video title and offers a return to the player after a match. The production build passed. The preview confirmed the matching status and return action. The displayed room title defaults to the filename and can be customized by the owner.

**Web channel category selector:** IPTV browsing now uses the shared themed selector. The Web production build and TypeScript check passed.

**Web YouTube search:** Activity, queue and link search now share a curated fallback when global search is unavailable. The production build passed. The local preview returned live search results in both the player and queue. The fallback path was not exercised in the browser.

**Web playback preview:** Selecting a NASA video from in-player discovery reached the YouTube playback surface. The embedded player API failed to load in the preview, which offered retry, device-only playback and an external link. The preview room was restored to its local video.

**Local file names:** The API persists an optional validated filename separately from the room title for direct and queued local sources. Web and desktop send the name, and Web restores it for previously saved selections. The preview showed the original name with a custom title. Two guest members verified direct and queued metadata through the local API. Migration 0083 was applied to the local preview database. Web production build, API and desktop typechecks, Drizzle consistency, and offline Rust check passed.

Web player browsing now fills the available player width. Channel, audio and quality selectors use the themed controls, and dropdown menus size to their options. The production build passed and the channel browser and category menu were inspected in the running preview.

YouTube discovery now shuffles the curated feed when opened and provides a Shuffle action. The production build passed and the local preview confirmed that the displayed order changes.

YouTube thumbnail cards now use a same-origin endpoint restricted to validated video IDs and the official thumbnail host. The build passed. Live Google search and rendered thumbnail images were verified locally. The preview browser still could not load the official player script, so synchronized playback remains unverified.

The YouTube player now displays the selected title and poster during loading and recovery. Automatic loading waits for the room player to mount. A local preview confirmed loading and the provider-error recovery state. The production build passed.

Queue YouTube thumbnails now load immediately and the dialog owns scrolling. The production build passed and live search results displayed thumbnails in the preview.

HLS quality and room audio-track selectors use the shared themed menu. The web production build and TypeScript check passed. Multi-track HLS playback remains unverified.

The room video-link field now accepts YouTube keywords or a direct link. The production build passed and the combined field was inspected in the preview. Global search is subject to the existing provider and account quotas.

YouTube search now permits five requests per account per rolling hour, retaining the global limit of 40 per Pacific day. The API build passed and live search and selection were verified in the local room preview.

The room People tab showed the signed-in guest as Here in the running preview. Typing the guest username after @ displayed a matching suggestion without sending a message.

**Web form controls:** Shared selectors now render themed, viewport-aware menus with keyboard navigation and no added arrow. The production build passed and selecting an option was verified in the room preview. Scheduling uses a themed calendar and local time entry. The calendar was not checked interactively.

**Empty player search:** The room’s initial player field now accepts search terms or a video URL. Search terms open the in-player YouTube results with the query submitted. The production build passed. The new empty-player transition was not checked interactively.

**Room roster refresh:** Web checks presence every 15 seconds in visible rooms and refreshes member details when the authorized roster changes. This keeps People and typed mention suggestions aligned with joins and departures. The production build passed. Multi-user timing remains unverified interactively.

**Queue previews:** Saved YouTube entries now show thumbnails and source labels. The queue dialog expands on desktop and uses one scroll area. The production build passed and a saved thumbnail was viewed in the local preview.

**Chat height:** The stacked room conversation now uses the available viewport height. The production build passed. Narrow-screen layout remains unverified interactively.

**YouTube eligibility follow-up:** The configured key returned HTTP 200 and an embeddable, non-kids status for the preview video. The local room progressed to the official player loader, which failed in the in-app browser. Embedded playback and synchronization remain unverified.

**Live YouTube player discovery:** The initial player view now loads the shuffled popular feed, retaining curated videos when the provider is unavailable. Thumbnail requests use a bounded cache and an alternate official host. The production build passed, and the local preview displayed six loaded thumbnails.

**Room interaction follow-up:** In the production preview, fullscreen chat could be shown and hidden independently, exit restored the normal layout, and typing @ suggested the guest owner. The People panel displayed that guest. Multi-client timing and embedded YouTube playback remain unverified.

**YouTube result eligibility:** Search checks result statuses in a single videos.list request and the popular feed uses the same eligibility rules as playback. API compilation passed. The production room preview returned live NASA search results after the API restart.

**Room list sizing:** Favorite controls and room icons now use matching 48-pixel boxes and 20-pixel icons. The production build passed and the room list preview confirmed both control dimensions.

**Two-guest presence verification:** Separate local guest sessions joined a temporary room. Both saw the owner, the owner saw the guest after its heartbeat, and the guest's leave heartbeat cleared live presence. The joining guest was cleared. The owner could not be cleared while owning the temporary room and remains subject to guest expiry.

**Web playback speed selector:** The room speed control now uses the shared viewport-aware themed selector. TypeScript and the production build passed, and the web server was restarted on port 3400. The local room preview displayed the selected file name and accepted a 1.25× speed selection.

**Pasted YouTube links:** Web and API fallback labels now identify the video by its YouTube ID instead of displaying the URL path as the title. Web production build and API compilation passed. The local services were restarted.

**Mobile YouTube recovery:** The player notice now expands to fit its actions on narrow screens. A 390-pixel preview showed the retry and alternate playback links without an inner scrollbar. The web production build passed.


## Free feature ports, 2026-12-28

The supervisor now also contains a separate single-session mTLS remote-worker agent and client. Its TypeScript check passed. Gateway media routing, remote bootstrap and fleet allocation integration remain open.

Web, API, media worker and supervisor TypeScript checks passed. Frozen offline lockfile validation passed. Browser, cloud, deployment and production-build behavior remain unverified for these changes.

Web/API source now includes authorized peer file ranges, local WebCodecs fallback, a bounded owner-published HLS relay, opt-in torrent playback, private S3 rendition storage and signed original downloads. Shared room watchlist titles, temporary-room extension and targeted invitation management are also implemented. Optional cloud provider adapters are present and disabled by default. Cloud allocation and pinned transport are now in source; live verification remains open. No billing or subscription enforcement was added. Browser, cloud and deployment behavior remain unverified. See [free feature porting](FREE_FEATURE_PORTING.md) and the [reference map](WATCHPARTY_PORT_MAP.md).

### Cloud worker integration

The supervisor now connects cloud allocation to session startup, pinned HTTPS enrollment, a single-session remote worker and a separately authenticated gateway path. Local workers remain the default. A loopback Neko sidecar connects the remote worker to the isolated session network. Cloud operation requires operator-provided images, private routing, credentials and trusted egress/TURN services. No cloud resources were created or deployed during development. Provisioning and media connectivity remain unverified live. Cloud infrastructure can incur charges while product features remain free.

The API TypeScript check and supervisor and gateway production compilations passed. Cloud startup and gateway routing require a coordinated API, supervisor and gateway release. Drain active sessions and preserve a compatible state backup before rollback.

### Shared-browser duration

The owner start contract accepts an optional duration from 60 seconds to 24 hours, bounded by the configured server maximum. The default lifetime remains unchanged. Migration 0105 records the requested duration for idempotent retries. A room-member options endpoint exposes the configured range through the Web transport. The visual selector remains open. API TypeScript and Drizzle consistency checks passed. The focused Web transport typecheck passed. The full Web check remains blocked by missing local installations of the pinned media packages.


### Free browser profiles and chat colors

The supervisor supports operator-approved cloud region and size profiles with a shared VM limit and persistent allocation identities. Room owners can select a profile, session length and supported display preset in the Web start panel. The API stores the requested profile for idempotent retries. Migration 0106 is generated and has not been applied. Web chat names use the theme accent for everyone.

The API and supervisor TypeScript checks, supervisor production build, Drizzle consistency check and focused Web typecheck passed. Cloud provisioning and browser media remain unverified. Cloud infrastructure can incur charges and stays disabled by default. See [the profile decision](decisions/0287-free-cloud-browser-profiles.md) for configuration and rollback requirements.


### Free large rooms

Room owners can configure up to 150 members, with the default remaining 50. API and client validators cover room membership, presence, moderation, viewer playheads and read counts. The existing LiveKit screen share and process-local HLS relay can serve the larger room. Migration 0107 updates the database constraint.

The higher limit does not establish live throughput. Coordinate client releases and apply the migration before using larger rooms. See [large rooms](decisions/0288-free-large-rooms.md) for limits.


### Shared HLS relay storage

The API can share HLS sessions and segments through an explicitly configured Redis endpoint. Local storage remains the default. Atomic store operations bound sessions, files and bytes, and publication is prepared under the room lock. A configured Redis outage returns an unavailable response.

The API TypeScript check passed. Live Redis and large-audience media behavior remain unverified. See [shared relay storage](decisions/0289-shared-hls-relay-storage.md) for configuration and failure limits.


### Desktop free browser options

Desktop now offers the same server-approved browser profiles, duration and display presets as Web. Native commands validate the options and start requests. Both clients retain the request ID and selection after an uncertain response. Desktop chat names use the theme accent for everyone.

Desktop TypeScript and offline Rust checks passed, as did the focused Web typecheck. Desktop runtime behavior remains unverified.

### Desktop peer files and room relays

Desktop can host and receive direct peer file ranges through room-authorized signaling and a native range bridge. It can also consume a Web or Android room HLS relay through a bounded authenticated native bridge. Peer capabilities are revoked when the desktop account or API origin changes. Desktop TypeScript and offline locked Cargo checks passed. Interactive playback and network recovery remain unverified. See [desktop room relay playback](decisions/0290-desktop-room-relay-playback.md).

### Peer signaling recovery

Redis signaling connections and commands now have bounded deadlines. A stalled connection fails the request and later requests can reconnect. The API TypeScript check passed. Runtime Redis recovery remains unverified. See [bounded peer signaling](decisions/0291-bounded-peer-signaling.md).

### Desktop relay publishing

Desktop owners can publish playable local files to the room HLS relay and restore the original source when stopping. Native transport validates identifiers and file bounds, and playback validation accepts only room-scoped relay paths. The desktop TypeScript and offline locked Cargo checks passed. MediaBunny integrity matches the Web lockfile. Offline pnpm supply-chain verification lacked cached metadata. WebView capture and cross-client playback remain unverified. See [desktop relay publishing](decisions/0292-desktop-room-relay-publishing.md).
