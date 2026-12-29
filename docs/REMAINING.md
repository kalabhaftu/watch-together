# Remaining work

**Admin workspace redesign**

Admin workspace visual and runtime verification remains open. Existing data and actions depend on the current API responses.

Verify Web room playback and queue recovery after a temporary connection loss, including a changed room state on reconnect and access loss during interruption.

Android discovery, catalog, library, screening, invitation and notification UI changes need physical-device verification, including returning from system notification settings.

Android native codec conversion and screen-audio gain need physical-device verification. Confirm relay seeking, audio alignment, rotation and device codec compatibility.

Android browser display presets need runtime verification against the configured supervisor. Offline debug assembly, unit checks and lint passed.

**Android browser start options**

Verify server-provided duration limits, cloud profiles and idempotent start retries with an enabled browser service.

**Android shared media**

Peer sharing, torrent playback and HLS relay paths require cross-client runtime verification. The HLS publisher remuxes compatible AVC/AAC samples and can convert other supported formats with device codecs. Codec availability, rotation and multi-client playback remain unverified.

**Android room controls and recovery**

Live multi-account and cross-client acceptance remains open, including synchronized playback, calls, projection, shared browser, permissions and notification recovery. Signed distribution requires a private keystore. Accessibility and low-end performance measurements remain open. See [Android acceptance evidence](ANDROID_ACCEPTANCE.md).

**Room management and queue navigation**

Verify watchlist title edits, media-pick refresh, queue filtering and temporary-room extension across clients when runtime verification is scheduled.

**Private rendition object storage**

Apply migration 0104 only during an authorized deployment. Verify S3 publication, playback, deletion and recovery after interrupted publication when runtime verification is scheduled.

**Private media originals in object storage**

Verify original upload, byte ranges, processing recovery and deletion with an authorized provider when runtime verification is scheduled.

**Object storage and shared-browser input**

Verify attachment reads, conditional writes and cleanup with an authorized S3-compatible provider when runtime verification is scheduled. Shared-browser text entry and the changed Chromium policy require runtime verification on recreated workers.

**Private download cache and buffering policy**

Windows cache cleanup, eviction and reuse, and live YouTube buffering reports remain unverified.

**Android private playback picture-in-picture**

The installed account has no stored videos. Private playback PiP remains unverified on a live asset. Cross-account pins, live call recovery and browser media also need runtime checks.

**Direct-message retention**

Migration 0103 is generated and awaits authorized application. Database concurrency, attachment cleanup and cross-client refresh remain unverified.

**Android message pins and notification revalidation**

The latest APK installed and basic navigation passed. Cross-account pins, live call recovery, processed playback, browser media and piano audio remain unverified.

**Private playback and download controls**

Browser audio selection and picture-in-picture, native download cancellation and partial-file removal, and gateway timeout/revocation cleanup remain unverified at runtime.

**Android call recovery and shared previews**

The latest APK installed successfully. The device notification shade was open during inspection. Live call media, shared-link framing and browser recovery still need runtime verification.

**Direct-message pins and notification revalidation**

Migration 0102 is generated and requires authorized application before the new pin routes are used. Verify concurrent pin limits, friendship revocation, message deletion and cross-client refresh when runtime verification is scheduled. Notification revalidation and account-switch behavior remain unverified in browsers.

**Piano keyboard layout and focus**

Visual layout, physical keyboard input and shared audio need manual verification on devices.

**Android processed sharing and activity controls**

The APK has since been installed. Processed sharing, browser reconnection and arcade interactions still need live verification.

**Desktop microphone level and signed installers**

Verify microphone attenuation, mute during processor changes, and push-to-talk transitions on Windows. Run the optional signing workflow only with an authorized code-signing certificate and timestamp service. Signed automatic updates remain unimplemented.

**Desktop window and push-to-talk**

Verify window restoration across monitor/DPI changes, tray launch and recovery, shortcut conflicts, permission denial, quick press/release, and microphone cleanup on disconnect or exit in an installed Windows build. Global push-to-talk is Windows-only. Signed automatic updates remain open.

**API descriptions**

Continue filling partial OpenAPI operations as their domains change. Schema compilation does not verify runtime responses.

**Android room recovery and mobile controls**

Physical room navigation was checked. France 24 could not connect on the device, leaving decoded live playback unverified. Multi-account synchronization, private media and call media still need runtime verification.

**Activity stage controls and piano**

Activity stage layout and piano audio still need manual device checks. Older clients that validate the previous MIDI range need updating before using the expanded piano range.

**Windows system notifications**

Installed Windows toast delivery and shortcut lookup remain unverified. Other desktop operating systems have no native notification implementation. Desktop TypeScript and the production build now pass.

**Processing failure diagnostics**

The breakdown covers current failed jobs, and can shrink when jobs are retried or removed. Database aggregation and Web rendering remain unverified at runtime.

**Release preparation**

Manual packaging workflows remain unexecuted. Windows signing, installation and Web/API activation remain open. Application rollback does not reverse database migrations.

**Processed room media and export contracts**

Live HLS-only room sharing, rendition loss and native playback remain unverified. OpenAPI cross-field and aggregate export limits remain enforced by runtime validators.

**Desktop room recovery and private playback**

Native realtime recovery, presence lease cleanup, queue moves and processed private-library HLS remain unverified at runtime.

**OpenAPI coverage**

Other partial operations still need detailed coverage. Account-export schemas are now described for v2-v10. Runtime behavior is not verified by schema compilation.

**Android chat, playback and watchlist parity**

The app has since been installed and room navigation checked. Live moderation, attachment retry, PiP, discovery privacy and conditional watchlist behavior remain unverified.

**Readiness and upload coordination**

Redis outage readiness, multi-replica upload recovery and room mention/presence privacy remain unverified at runtime. Upload assembly holds a database connection while coordinating replicas.

**Private playback and message recovery**

Live playback of processed non-native originals and paginated read-receipt behavior remain unverified. Room reaction recovery after reconnect also needs runtime verification.

**Queue controls and recovery**

Runtime verification remains open for queue moves, media cancellation and shared-browser status recovery. The supervisor must be updated before the API for the new status endpoint.

**Database pool monitoring and browser termination audit**

Live pool saturation, shared-browser termination reconciliation and Web playback recovery remain unverified. Desktop unified preferences require the updated API.

**Unified notification preferences and admin activity**

Live notification delivery, active-room counts, call reconnection and concurrent upload expiry remain unverified.

**Android room and client parity batch**

Live socket handshakes, stage continuity and updated UI interactions remain unverified. Room chat moderation, pin actions, reaction recovery and multi-file attachments still need parity work.

**Configurable HLS targets and conditional watchlists**

Live FFmpeg output with custom targets and watchlist revalidation across account changes remain unverified. See [ADR 0267](decisions/0267-configurable-hls-targets.md) and [ADR 0268](decisions/0268-conditional-watchlists.md).

**Discovery privacy and realtime recovery**

Migration 0101 has not been applied to staging. Live privacy enforcement, recent-participant requests, export v10 and realtime handover remain unverified. Socket.IO and SSE do not share event IDs, so exactly-once delivery during handover is not guaranteed.

**Low-bandwidth connection handling**

Browser verification of offline recovery remains open. API compression currently covers public OpenAPI JSON only. Other routes need a sensitivity review before enabling compression.

**Android adaptive room navigation**

Visual inspection of the latest room navigation remains open.

**Android deletion schedules and browser search**

Live scheduling, cancellation and shared-browser search remain unverified. Scheduled deletion requires the updated API and migration.

**Media processing host preflight**

Staging processing remains idle. Host configuration, container health and actual transcode playback need verification. See [ADR 0263](decisions/0263-media-processing-host-preflight.md).

**Adaptive room toolbar labels**

The live room toolbar can be reviewed at the current browser zoom. Source checks and representative layout review passed. See [ADR 0265](decisions/0265-adaptive-room-toolbar-labels.md).

**Room toolbar and catalog artwork**

Manual review remains useful for the live room toolbar and catalog loading on a slow connection. Source checks and representative visual review passed. See [ADR 0264](decisions/0264-room-toolbar-and-catalog-artwork.md).

**Shared browser viewport and startup**

Live verification of managed extension installation, startup tab dismissal, remote display fit and site access remains outstanding. The pinned Neko image was unavailable locally. See [ADR 0263](decisions/0263-shared-browser-viewport-and-startup.md).

**PostgreSQL transaction query ordering**

The source fixes remain to be deployed and verified. The source of the observed staging warning is unconfirmed.

**Android microphone level**

Live microphone attenuation and device-audio mixing remain unverified.

**Private media recovery tooling**

An actual paired restore, access-control verification and encrypted off-host retention remain outstanding. See [ADR 0261](decisions/0261-private-media-recovery.md).

**Web private-library drag and drop**

Browser interaction and interrupted-upload recovery after a drop remain unverified.

**Private media deletion schedules and HLS stream copy**

Migration 0100 and live filesystem, concurrency and FFmpeg verification remain outstanding. Schedule editing is currently Web-only. See [ADR 0258](decisions/0258-private-media-deletion-schedule.md) and [ADR 0259](decisions/0259-hls-stream-copy-eligibility.md).

**Android recent participants**

Live privacy filtering and friend-request behavior remain unverified on Android. Migration 0098 is required on the API.

**Low-bandwidth HLS profiles**

Migration 0099 and live transcode and playback verification remain outstanding. Existing assets need reprocessing to gain the new profiles. See [ADR 0256](decisions/0256-low-bandwidth-hls-profiles.md).

**Android shared-browser touch input**

Live gesture and remote browser behavior remain unverified.

**Android public browser gateway**

Live gateway playback and renewal remain unverified. The API must announce its configured public gateway origin.

**Recent participants**

Apply migration 0098 and verify co-presence, privacy changes, blocking and cleanup with two accounts. See [ADR 0254](decisions/0254-recent-participants.md).

**Web microphone level**

Verify attenuation, mute, push to talk, device switching and reconnect during a live call. See [ADR 0255](decisions/0255-web-microphone-level.md).

**API call, social and administration schemas**

Schemas are in source for direct calls, friends, blocks, presence, media processing and admin operations. Served delivery and other partial operation schemas remain open. See [ADR 0253](decisions/0253-call-social-admin-openapi.md).

**Android cached-session and chat focus**

Live outage recovery and incoming-camera subscription behavior remain unverified. The native status bar and chat composer were inspected on the Tecno.

**Android incoming camera voice priority**

Live call behavior and actual voice continuity remain unverified.

**Desktop shared-browser viewer**

The native bridge and viewer are in source. Live Windows WebView, WebRTC relay, audio, input and cleanup verification remain open. See [ADR 0252](decisions/0252-desktop-shared-browser-viewer.md).

**Android automatic audio fallback**

Live switching and bandwidth savings remain unverified on Android.

**Watchlist OpenAPI**

Verify the served watchlist schemas. Other operation coverage remains open. See [ADR 0250](decisions/0250-watchlist-openapi.md).

**Web voice priority**

Verify remote camera pausing and restoration, new publications and reconnects during a live call. See [ADR 0248](decisions/0248-web-voice-priority.md).

**Watch-history OpenAPI**

Verify the served watch-history schemas. Other operation coverage remains open. See [ADR 0249](decisions/0249-watch-history-openapi.md).

**Android system status bar and outbox recovery**

Physical status-bar appearance and live outbox recovery remain unverified.

**Discovery OpenAPI coverage**

Verify the served discovery OpenAPI document. Other operation schema coverage remains open.

**Web automatic audio fallback**

Verify sustained slow estimates, recovery, manual overrides, playback position and actual bandwidth on supported first-party HLS. Native and external sources are outside this fallback. See [ADR 0246](decisions/0246-web-automatic-audio-fallback.md).

**Android shared-browser media progress**

Live WebRTC stall detection and recovery remain unverified.

**Account audio-only playback preference**

Apply migration 0097 before deploying the API and update clients together. Verify audio output, position and paused state, manual overrides, fallback and measured bandwidth on each platform. Existing single-track assets may require reprocessing. See [ADR 0245](decisions/0245-account-audio-only-preference.md).

**Web outbox identity recovery**

Live outage and account-switch behavior remain unverified. See [ADR 0243](decisions/0243-web-outbox-identity-recovery.md).

**Shared-browser media recovery**

Live WebRTC recovery and background behavior remain unverified. See [ADR 0242](decisions/0242-shared-browser-media-recovery.md).

**Android shared-browser credential renewal**

Live renewal, expiry and role changes remain unverified.

**Web installation guidance**

Browser installation and standalone launch remain unverified. See [ADR 0241](decisions/0241-web-install-guidance.md).

**Desktop completion and SSE schemas**

Native playback and served OpenAPI delivery remain unverified. See [ADR 0240](decisions/0240-desktop-completion-and-event-schemas.md).

**Android playback completion**

Live queue advancement, final-item pause and uncertain-response recovery remain unverified. ADB was disconnected during installation.

**Shared-browser credential renewal**

Live renewal, expiry and role-change behavior remain unverified. See [ADR 0239](decisions/0239-shared-browser-credential-renewal.md).

**Web playback completion**

Live multi-client verification remains for queue advancement, final-item pause, unavailable items and device consent. Android requires separate integration. See [ADR 0238](decisions/0238-web-playback-completion.md).

**Android guest playback recovery**

Install the latest APK when ADB reconnects. Verify guest expiry, prolonged disconnection, paused seeks, clock changes and fullscreen on an unlocked device.

**Playback clocks and supervisor state locks**

Verify Web synchronization across device clock changes and sleep. On Linux, confirm util-linux flock, local filesystem support, legacy lock migration and crash restart in an isolated staging release. Check notification schemas in the served OpenAPI document. See [ADR 0235](decisions/0235-web-monotonic-playback-clock.md), [ADR 0236](decisions/0236-linux-supervisor-state-lock.md) and [ADR 0237](decisions/0237-notification-openapi.md).


**Web guest-room recovery**

Verify invite expiry and revocation, temporary network loss, prolonged disconnection and resumed native playback in a browser. Check screening schemas in the served OpenAPI document. See [ADR 0234](decisions/0234-guest-room-recovery.md).


**Android system bars and buffering pauses**

Verify the system status bar and cutout spacing on the unlocked Tecno. After API migration 0096, verify owner settings and sustained buffering with two signed-in room members.

**Room buffering pauses**

Verify owner opt-in, sustained buffering, revision races, cooldown and manual resume with two signed-in Web members after migration 0096. Guest, native and embedded players do not report buffering. See [ADR 0233](decisions/0233-room-buffering-pause.md).

**Android touch seeking**

Verify double-taps, horizontal swipes, vertical scrolling and permission changes during a live room on an unlocked device.

**Android streaming guide**

Verify the example video, provider handoff and return to call controls on an unlocked device.

**Android guest room guide**

Verify first entry, skipping, scrolling to the account card and replay on an unlocked device.

**Android performance diagnostics**

Check frame reports, stopping measurement and foreground lifecycle on an unlocked device.

**HTTP error collection**

Verify runtime log collection and retention. External alerting is not configured. See [ADR 0217](decisions/0217-http-error-events.md).

**Android API version**

Android selects `/v1` when its public liveness endpoint is available and uses the healthy legacy boundary on older servers. Verify authenticated requests, streams, uploads and private playback against a released versioned API.

**Android camera capture quality**

Capture targets and account defaults are in source. Verify actual camera dimensions, device selection, switching and network changes during a call.

**API schema coverage**

Continue documenting remaining operations, including streams and query parameters.

**Web performance**

Measure interaction latency, real transfer size and playback on representative devices. Static asset budgets cover build output only. See [performance](PERFORMANCE.md).

**Database recovery**

Verify backup and restore against an isolated PostgreSQL database and separately verify private media recovery. See [recovery instructions](DATABASE_RECOVERY.md).

**Shared rate limits**

Verify configured Redis limits across API instances and confirm 503 behavior during an outage. See [ADR 0211](decisions/0211-shared-api-rate-limits.md).

**CI builds**

Verify the new workflows on GitHub. Rust formatting enforcement and signed release workflows remain open. See [CI](CI.md).

**API documentation**

Complete schema coverage for remaining operations, including streaming and query parameters. Route discovery is available. See [ADR 0209](decisions/0209-generated-openapi.md).

**Desktop notifications**

Verify the new alert navigation, preference controls and export v9 in the desktop client. See [ADR 0208](decisions/0208-desktop-notification-parity.md).

**Android push delivery**

Native registration and authenticated refresh handling are in source. Configure Firebase and verify live delivery, token rotation and account switching. See [ADR 0207](decisions/0207-android-push-backend.md).

**Room chat retention**

Verify expiry, report races, attachment cleanup and live invalidation with migration 0095 in an isolated environment. Direct-message retention remains outside this setting. See [ADR 0206](decisions/0206-room-chat-retention.md).

**Operational retention**

Verify bounded cleanup and pending-job preservation against a database. Retention of user content remains governed by separate deletion workflows. See [ADR 0205](decisions/0205-operational-outbox-retention.md).

**Android room mention suggestions**

Caret-aware suggestions are in source. Device keyboard interaction remains unverified.

**Notification staging release**

Activate the staged API and Web when the execution environment permits it. Verify account alerts and preferences. Media completion additionally requires the new worker and enabled processing. See [ADR 0204](decisions/0204-notification-staging-release.md).

**Android account-security notifications and export**

Native security alerts, preferences and version 9 validation are in source. Live delivery and export remain unverified. See [ADR 0203](decisions/0203-account-security-notifications.md).

**Account security notifications**

Verify migration 0093, password-reset and email-change notifications, preference enforcement and generic push delivery in a staging environment. See [ADR 0203](decisions/0203-account-security-notifications.md).

**Android media-processing notifications and export**

The native feed, preference and version 8 export are in source. Live processing delivery and export require verification against an updated API.

**Media processing notifications**

Verify migration 0092 and completion notifications with a real processing job, including disabled preferences, push delivery and asset deletion. Staging transcoding remains disabled. See [ADR 0202](decisions/0202-media-processing-notifications.md).

**Android shared-browser navigation**

Input pacing and channel readiness are in the Android viewer. Live navigation and control revocation remain unverified.

**Staging Web room calls**

Two-account Web audio and camera passed with synthetic devices. Physical devices, screen sharing, direct calls and network recovery remain unverified. See [ADR 0201](decisions/0201-staging-room-call-verification.md).

**Android notification navigation**

Account-scoped notification tap routing is in source. Device delivery and account-switch behavior remain unverified.

**Android host-stream joining**

Automatic joining is in source. Live multi-account playback and audio switching remain unverified.

**Media processing staging**

Dispatch and processor lifetime fixes are in source. Container builds and end-to-end transcoding remain unverified on the VPS. See [ADR 0200](decisions/0200-media-processing-dispatch.md).

**Shared-browser staging verification**

Chromium video, navigation, permissions and cleanup passed on staging. Audible output and effective filtering remain unverified. See [ADR 0199](decisions/0199-staging-port-and-browser-navigation.md).

**Android network and backup security**

Device TLS and backup/transfer behavior remain unverified.

**Android room chat and player layout**

Physical review of the compact composer and host-stream settings remains open.

**Android room stage navigation**

Verify compact toolbar accessibility and stage switching on the device.

**Android activity artwork**

The new artwork is packaged. Physical-device layout verification remains open.

**Shared contract production builds**

The Next bundler resolution failure is fixed in source and the staged Linux API/Web builds passed. Live release verification remains separate. See [ADR 0198](decisions/0198-shared-contract-bundler-resolution.md).

**Android event stream recovery**

Network interruption and authorization-expiry behavior still need device verification.

**Android automatic playback quality**

Verify quality changes and actual data use on devices as network conditions change. Reported link bandwidth is an approximate platform hint.

**Android playback clock and ordering**

Verify clock accuracy and snapshot ordering during reconnects and constrained network conditions on a device.

**Web DASH data saver**

Automatic quality caps are in source. Browser playback and data use under changing network conditions remain unverified. See [ADR 0197](decisions/0197-web-dash-data-saver.md).

**Android system status bar and room playback fallback**

The platform-default status-bar styling is installed. Visual review on the unlocked device and synchronized HLS fallback remain outstanding.

**Web event stream recovery**

Terminal stream retries and direct-message refresh are in source. Live failure and recovery behavior remains unverified. See [ADR 0196](decisions/0196-web-event-source-recovery.md).

**Web room private HLS fallback**

The authenticated original-file fallback is in source. Browser codec support and synchronized recovery remain unverified. See [ADR 0195](decisions/0195-web-room-private-hls-fallback.md).

**Stable room media source selection**

Selection now persists the chosen source. Live processing and multi-client playback transitions remain unverified. See [ADR 0194](decisions/0194-stable-room-media-source.md).

**Web playback clock and ordering**

Snapshot ordering and round-trip clock estimation are in source. Live synchronization under constrained networks remains unverified. See [ADR 0193](decisions/0193-web-playback-clock-and-ordering.md).

**Desktop room read receipts**

Read-position updates and author counts are in source. Native focus, scrolling and live multi-account behavior remain unverified. See [ADR 0192](decisions/0192-desktop-room-read-receipts.md).

**Desktop HLS audio only**

Manual Audio only is in source for authorized first-party HLS. Native playback, recovery and network savings remain unverified. See [ADR 0191](decisions/0191-desktop-hls-audio-only.md).

**Desktop private HLS playback**

The authorized HLS adapter is in source and desktop checks passed. Native WebView playback and revocation remain unverified. Desktop audio-only support is tracked under [ADR 0191](decisions/0191-desktop-hls-audio-only.md). See [ADR 0190](decisions/0190-desktop-private-hls.md).

**Android shared-browser start recovery**

The native client retains uncertain start IDs and the display preset in saved UI state. Lost-response recovery and activity recreation remain unverified on device. See [ADR 0189](decisions/0189-web-shared-browser-start-replay.md).

**Web settings and subtitle navigation**

Room settings links and cover preview are in source, as are subtitle search links in the library and queue managers. Verify browser navigation, permissions, cover display and provider imports. See [ADR 0188](decisions/0188-web-room-settings-navigation.md).

**HLS audio only**

Verify the manual Web, Android and desktop options on first-party VOD after migration 0091. Existing single-track assets need reprocessing. Verify Android audio-playlist switching and network use. External/live sources and automatic fallback remain open. See [ADR 0185](decisions/0185-first-party-hls-audio-only.md) and [ADR 0191](decisions/0191-desktop-hls-audio-only.md).

**Shared room and social limits**

Verify Redis expiry, reset, scope isolation and failure behavior across replicas. Other domains retain their existing limiters. See [ADR 0184](decisions/0184-shared-room-social-limits.md).

**Android shared-browser credential renewal**

Role-change and expiry renewal are in source. Verify media recovery and permission changes on a physical device with a second account. See [ADR 0180](decisions/0180-browser-credential-renewal.md).

**Playback request replay verification**

Apply migration 0090 in the verification environment and check lost responses, conflicting IDs, revoked access, concurrent commands and receipt expiry. Web, Android and desktop use identified playback requests with a single retry. Live replay remains unverified. See [ADR 0175](decisions/0175-playback-request-replay.md).

**Room chat read receipts**

API read positions, unread counts and author receipt queries are in source. Web and Android mark visible latest chat messages and display author receipts. Android chat history and draft retention are in source and need device verification. Migration and live multi-account verification remain open. See [ADR 0173](decisions/0173-room-message-read-positions.md) and [ADR 0187](decisions/0187-web-room-read-count-display.md).

**Room covers**

API, Web room settings and Android room tools are in source. Migration application and live access checks remain open. Android includes authorized guest cover viewing. See [ADR 0171](decisions/0171-room-cover-images.md) and [ADR 0188](decisions/0188-web-room-settings-navigation.md).

**Room moderators**

API permissions and a Web moderation screen linked from room settings are implemented under [ADR 0170](decisions/0170-room-moderator-permissions.md) and [ADR 0188](decisions/0188-web-room-settings-navigation.md). Live verification remains open. Android moderator controls are in source. Migration 0087 is required.

**Deferred product ideas**

The [Stitch inventory](STITCH_WEB_GAPS.md) is a record of optional ideas for review after the master brief is built. Only overlapping master requirements belong in the current implementation roadmap.

**Web subtitle search integration**

Web search and import pages are linked from the library and queue managers. Android destination imports are in source. Live provider access and database import verification remain open. Multi-part imports remain unsupported. See [ADR 0169](decisions/0169-web-subtitle-import-screens.md) and [ADR 0188](decisions/0188-web-room-settings-navigation.md).

**Friends-only room integration**

The API and Web settings page are implemented under [ADR 0168](decisions/0168-friends-only-room-joins.md). Workspace navigation, migration application and live authorization checks remain open. Existing room members retain access when the setting changes.

**Browser staging API revision**

The staging API lacks room deletion, so the guarded browser diagnostics cannot create disposable resources safely. Stage the current API after reviewing migrations and rollback, then verify media, navigation and cleanup. See [ADR 0167](decisions/0167-browser-diagnostic-cleanup-preflight.md).

**Shared-browser capacity**

Configured session and Docker worker-limit feedback is implemented in supervisor, API and Web source. Verify exhaustion, compensating cleanup and retry in staging. Cleanup failures remain generic outages.

**Processed audio, account switching and cluster metrics**

The multi-audio HLS pipeline, desktop account binding and Redis HTTP aggregation are implemented in source. Verify migration 0085, live processing and playback, native account switching, and Redis failure behavior. The Web metrics page is in source under ADR 0165. Live authorization and Redis behavior remain unverified. See [ADR 0163](decisions/0163-multiple-hls-audio-tracks.md), [ADR 0162](decisions/0162-desktop-library-account-binding.md) and [ADR 0161](decisions/0161-cluster-http-metrics.md).

**Desktop subtitles and operational metrics**

Native library and current URL queue subtitle management and restricted API time series are implemented in source. See [ADR 0159](decisions/0159-desktop-queue-subtitles.md). Verify native upload, removal and playback refresh, plus live metrics authorization and overhead. The Web metrics page is in source under ADR 0165. Live authorization and Redis behavior remain unverified. Cluster aggregation is implemented in source under ADR 0161. See [ADR 0157](decisions/0157-desktop-library-subtitle-management.md) and [ADR 0158](decisions/0158-http-metrics-time-series.md).

**Shared-browser follow-up**

An isolated relay probe decoded video, but the latest Web diagnostic stalled on JavaScript assets before reaching the browser controls. VPS loopback assets responded quickly. The deployed room deletion request returned 404 during cleanup, and the disposable data was subsequently removed. Investigate public asset loading and the deployed API version. Destination loading, audio, filtering and automatic permission recovery remain open. See [ADR 0156](decisions/0156-browser-second-account-video.md).

**Desktop sharing and shared limits**

Native room sharing and playback remain unverified. Shared attachment upload, profile photo save and watch-history limits need Redis runtime verification. Browser navigation succeeded on a second staging attempt after an earlier unavailable page. Audio, filtering and live second-account control remain open. See [ADR 0150](decisions/0150-desktop-room-library-sharing.md) and [ADR 0151](decisions/0151-shared-upload-and-history-limits.md).

**Android live verification**

The latest APK installed on the Tecno and the standard status bar was visible. Offline assembly, 11 unit checks and lint passed. Live multi-user playback, foreground notification delivery, provider-backed YouTube browsing, calls, screen sharing, PiP and additional cutout configurations still require runtime verification.

**Administrative audit and desktop room picks**

Audit history needs live authorization and pagination verification after migration 0084. Desktop room picks need native and live API verification. See [ADR 0148](decisions/0148-administrative-audit-history.md) and [ADR 0149](decisions/0149-desktop-room-media-picks.md).

**Browser input and desktop room media**

Two-account browser API permissions and gateway denial passed. Live second-client input, audio and filtering remain unverified. Desktop can view Web-created shares in source; creating shares from desktop and native runtime verification remain open. See [ADR 0146](decisions/0146-shared-browser-controller-smoke.md) and [ADR 0147](decisions/0147-desktop-room-private-playback.md).

**Media upload limits**

Verify shared upload and subtitle creation limits across replicas and check cancellation and deletion during Redis outages. See [ADR 0145](decisions/0145-shared-media-upload-limits.md).

**Web shared-browser follow-up**

Web start, join, video and stop passed in staging through a loopback SSH tunnel. Audible output, filtering, multi-account control and ordinary client networking remain to be verified. See [ADR 0144](decisions/0144-web-room-browser-playback.md).

**Social limits and desktop title colors**

Verify shared social and message search limits against Redis and check desktop title colors in the native WebView with a second client. See [ADR 0142](decisions/0142-shared-social-search-limits.md) and [ADR 0143](decisions/0143-desktop-room-title-colors.md).

**Shared room media limits**

Verify cross-replica token limits and LiveKit behavior. Token stop and revocation remain independent of the limiter. See [ADR 0141](decisions/0141-shared-room-media-limits.md).

**Shared chat limits**

Verify cross-replica chat rate limits and Redis failures. Other room and social write limits still use process-local buckets. See [ADR 0140](decisions/0140-shared-chat-limits.md).

**Shared-browser runtime verification**

External Chromium-based video decoding and signaling passed on staging. Audible output, effective filtering and external multi-user controls remain open. The in-app browser failure is unexplained. See [ADR 0139](decisions/0139-shared-browser-external-media.md).

**Shared-browser administration health:** Verify the restricted Web view and API-to-supervisor mTLS preflight against the matching deployed releases. Live media and filtering require separate verification. See [ADR 0138](decisions/0138-admin-shared-browser-health.md).

**Android runtime verification**

Verify the current native APK on a physical device with a second account. Direct-call permissions, connection recovery, media and screen-share behavior, live room synchronization and visual parity remain open. Private library saved-track selection is in Web, desktop and Android source and needs live playback and owner-isolation verification. Desktop WebView seeking and account switching remain unverified. See [ADR 0137](decisions/0137-desktop-private-library-playback.md). See [ADR 0133](decisions/0133-private-library-subtitle-content.md).

**Direct calls**

Web, desktop and Android call controls and missed-call presentation are in source. Verify browser and desktop media and Android device behavior. Desktop call updates use polling. Verify LiveKit, missed-call notifications, relationship revocation and provider cleanup after migration 0082. See [ADR 0132](decisions/0132-direct-calls.md).

**Shared access limits:** Verify Redis expiry, failure behavior and concurrent password attempts across replicas. Guest, password, short invitation, presence and room/social application limits use Redis when configured. See [ADR 0134](decisions/0134-shared-guest-and-room-access-limits.md) and [ADR 0184](decisions/0184-shared-room-social-limits.md).

**Realtime delivery:** Room and direct-message event relays use Redis when configured. Remote delivery rechecks access. Room streams close on relay failure and retry without reporting lost membership. Room reconciliation runs in staggered batches. Direct-message polling recovers missed wake-ups. API typecheck and build passed. Multi-instance runtime behavior remains unverified. See [ADR 0130](decisions/0130-redis-realtime-events.md).

**Android device verification:** Installation, initial navigation and API readiness passed on the connected device. Verify multi-user playback, calls, screen sharing, PiP, notifications and visual parity. Host-stream audio remains open. Screen-share audio is implemented through the active microphone and awaits live verification.

**Remote queue lists:** Verify browser cross-origin loading and cancellation. Android preview controls are in source. Native network behavior remains unverified.

**Shared-browser verification:** Staging Chromium displayed the requested remote page with an audio track. Audible output and effective filtering remain unverified. Display presets require migration 0080 and a coordinated release.

**Room title colors:** Apply migration 0079 and verify owner authorization, display contrast and updates. Android owner controls are in source. Live updates remain unverified.

**Viewer playheads:** Verify live multi-user reporting, cleanup and Redis sharing across API replicas. Android opt-in controls are in source. See [ADR 0128](decisions/0128-redis-viewer-playheads.md).

**Temporary rooms:** Apply migration 0078 and verify expiry, owner promotion and cleanup. Android creation and promotion controls are in source. Device behavior remains unverified. The current lifetime is fixed from creation.

**Room deletion:** Verify live deletion and external cleanup failures. Android deletion controls are in source. Native behavior remains unverified. See [ADR 0120](decisions/0120-explicit-room-deletion.md).

**Room media picks:** Apply migration 0077 and verify live authorization, revision conflicts and queue actions. Picks currently use a separate Web page.

**Private room links:** Apply migration 0076 and verify authorization, concurrent claims, rename and Web navigation. Android link management is in source. Native navigation remains unverified.

**Room playback activity:** Apply migration 0075 and verify live authorization, event retention, coalescing and Web timeline behavior. Android renders the timeline in source. Native behavior remains unverified.

**Room chat timestamps:** Apply migration 0074 and verify live capture, authorization, offline delivery and deletion. No deployment was performed.

**Web user, room and flag administration:** Apply migration 0073 and verify session revocation, all join paths, feature changes and audit persistence in the target environment. See [ADR 0115](decisions/0115-admin-users-rooms-and-flags.md).

**Administration health and storage:** Apply migration 0072 before starting updated API or worker processes. Verify Redis connectivity, authorization, policy changes and concurrent quota enforcement with matching deployment caps. See [ADR 0114](decisions/0114-admin-health-and-storage-limits.md).

**Web shared-browser administration:** Apply migration 0071 to the intended database and verify administrator access, grant revocation, supervisor stop, audit persistence and interrupted recovery. See [ADR 0113](decisions/0113-admin-browser-termination.md).

**Desktop room chat clearing:** Desktop now includes owner-confirmed bulk clearing through the typed Tauri command. Desktop TypeScript and offline locked Cargo checks passed. Native runtime verification remains open.

**Room chat clearing:** Web/API source is implemented. Desktop parity and runtime verification remain open. Shared-browser extension readiness needs staging verification.

**Chat and performance:** Emoji insertion and Web low-memory controls are implemented in source. Interactive verification remains open. Shared-browser mounted-policy verification needs a live Docker archive and worker smoke check.

**Chat links:** Browser and native link opening remain unverified. Remote previews are intentionally excluded. See [ADR 0105](decisions/0105-chat-https-links.md).

**YouTube browsing and subtitle URLs:** Live provider calls, owner authorization, quota behavior, interactive queue selection and cross-origin subtitle playback remain unverified. See [ADR 0102](decisions/0102-youtube-playlist-browsing.md), [ADR 0103](decisions/0103-youtube-keyword-search.md) and [ADR 0104](decisions/0104-local-subtitle-urls.md).

**Pasted queue import:** Live authorization, concurrency and interactive preview remain unverified. See [ADR 0101](decisions/0101-pasted-queue-import.md).

**Help and diagnostics:** Web navigation integration and interactive Web/native verification remain. See [ADR 0100](decisions/0100-help-and-connection-diagnostics.md).

**Local catch-up and chat sounds:** Interactive browser and native verification remains, including background throttling and reconnect behavior. See [ADR 0098](decisions/0098-local-playback-catch-up.md) and [ADR 0099](decisions/0099-background-room-chat-sound.md).

**Active invitation details:** Runtime verification remains for owner-only metadata and older API fallback. See [ADR 0097](decisions/0097-active-invite-guest-details.md).

**Desktop room details:** Native verification remains for configurable invitations, queue reordering and the screening room picker. See [ADR 0096](decisions/0096-desktop-guest-and-queue-parity.md).

**Desktop guest and queue parity:** Source is in place. Native session handling, invite promotion, guest cleanup and selected queue playback remain unverified. See [ADR 0096](decisions/0096-desktop-guest-and-queue-parity.md).

**Discovery genres:** Verify Web and desktop movie/TV genre browsing and pagination with a configured TMDB token. See [ADR 0094](decisions/0094-discovery-genre-browsing.md).

**Voice ducking:** Verify opt-in local volume attenuation and restoration during live voice calls on Web and desktop. See [ADR 0093](decisions/0093-voice-playback-ducking.md).

**Platform report escalation:** Web/API source includes explicit owner escalation and restricted administrator review. Apply migration 0067 and verify authorization, decisions and export v6. See [ADR 0092](decisions/0092-platform-report-escalation.md).

**Administration:** Web-only overview and restricted report escalation review are in source. Verify authorization, totals and review decisions. Further management workflows remain open. See [ADR 0090](decisions/0090-restricted-admin-overview.md) and [ADR 0092](decisions/0092-platform-report-escalation.md).

**Room message reports:** Web/API and desktop room-owner workflows are in source. Apply migrations 0066–0067 and verify authorization, decisions, cleanup and export v6. Platform escalation review is Web-only. See [ADR 0089](decisions/0089-room-message-reports.md) and [ADR 0092](decisions/0092-platform-report-escalation.md).

**Direct-message reactions:** Web/API source is in place under [ADR 0086](decisions/0086-direct-message-reactions.md). Apply migrations 0064-0065 and verify authorization, live updates, cleanup and export. Desktop controls are in source; native behavior remains unverified.

**Account email changes:** Web/API source is in place under [ADR 0085](decisions/0085-account-email-change.md). Apply migration 0063 and verify delivery, confirmation, revocation and cleanup. Desktop can request a change; confirmation uses the emailed Web link. Native behavior remains unverified.

**Create from a link:** Web/API source is in place under [ADR 0080](decisions/0080-room-creation-from-link.md). Runtime verification and the reference Discord command remain open.

**Room queue suggestions:** Web/API source is in place under [ADR 0079](decisions/0079-room-queue-suggestions.md). Migration 0060 and runtime verification remain pending. Desktop management is in source; native behavior remains unverified. Web/API playback rights are implemented under [ADR 0081](decisions/0081-room-playback-permissions.md), with migration 0061 and runtime verification pending.

**Room screenings:** Web/API source is in place under [ADR 0078](decisions/0078-room-screenings.md). Apply migration 0059 and verify authorization, reminder delivery, calendar imports and account exports on the target runtime. Desktop screening management is in source; native calendar download and interaction remain unverified.

Guest viewing of direct HTTPS video, supported HLS and eligible YouTube is implemented in source. The [guest invite scope](development/GUEST_INVITES.md) tracks verification and the room capabilities still reserved for signed-in members.

Guest sessions are expiring, revocable and room-scoped. Local API verification covered redemption, use limits, scoped access and revocation. Browser playback and guest invitation layouts still need manual review.

**Guest identity ladder source (2026-12-21):** Invite-link viewing and temporary guest accounts are unified under the Guest concept. The landing page defaults to Continue as guest; invite-link viewers can watch first and are prompted to continue with a guest account or sign in without unmounting playback. Choosing the guest account promotes the room seat atomically with both cookies and clears the link-only guest cookie; choosing sign-in returns to the same invite and keeps invite-link fallback available. Existing guest accounts can add an email and password in place, preserving user ID, rooms, memberships, history and watchlist until email verification; pending upgraded accounts are excluded from social discovery and account deletion until verified. Migration 0055 renames `is_anonymous` to `is_guest` and was applied to the local `watch` preview database on 2026-12-21. Local HTTP smoke tests covered guest creation/settings, in-place upgrade plus pending-account exclusions, verification, deletion/clear, invite-link join/view and atomic promotion. API typecheck/build, Web typecheck/production build and Drizzle consistency passed; no tests. Automatic 30-day guest expiry with owned-room handoff/deletion was implemented and locally smoke-tested on 2026-12-25. Verify interactive browser/Tauri UI, email delivery, expired/revoked/locked/full invitation promotion conflicts, rate limits and VPS staging.

The [Stitch ideas](STITCH_WEB_GAPS.md) and [WatchParty port gaps](WATCHPARTY_WEB_GAPS.md) record feature candidates from the reference review. Manual browser review of the final web redesign remains open.

**Current Android work:** Native Kotlin/Compose source is under `apps/android`. Verify playback, video-only host publishing, calls, screen sharing, shared-browser media and permissions on a physical device. Screen-share audio and immediate push remain open. See the [Android feature status](FEATURE_MATRIX.md#native-android-status). Older dated feature notes below retain their historical status.

**Shared cloud browser:** Staging Web/API, supervisor and gateway are active for authorized room members. Headless Chromium received video and an audio track, accepted unmute and acknowledged navigation input using staged public static assets. Two-account controller revocation and member removal passed on the VPS. The requested remote page was subsequently captured in the video. Audible output, effective filtering and comprehensive isolation remain open. See the [recovery runbook](../deploy/shared-browser/VPS_RECOVERY.md).

**Desktop Home dashboard:** Source and the TypeScript/Vite production build are in place. The dashboard composes focused room, API-health, online-friend, and recent-history previews. Verify account-switch and failure/retry states, responsive layout, and screen-reader behavior in the actual Tauri window.

Official YouTube room playback and its private Watch History progress adapter have Web/API/Tauri source under [ADR 0073](decisions/0073-youtube-embed-playback.md) and [ADR 0007](decisions/0007-private-watch-history.md), but provider and runtime behavior remain unverified. Configure the restricted `YOUTUBE_DATA_API_KEY` and verify provider checks, policy blocks, browser/WebView autoplay, native player controls, room synchronization, and no history write before explicit load and a usable duration. Verify initial and periodic progress waits for current-revision synchronization, paused nonzero starts, and fresh pause/end reads; source-exit checkpoints remain best effort when throttled or in flight. Desktop dependencies are installed; the desktop TypeScript no-emit check passes; packaged Windows WebView origin/referrer behavior may produce YouTube error 153 and needs a runtime check. Android remains open. The API quota limit is process-local, so shared quota state is required before multi-instance deployment.

Web/API and Tauri room and direct-message attachment clients are implemented in source, including owner-only deletion of pending uploads and metadata-only retry outboxes; migration 0051 is applied only to the isolated verification database. Runtime verification remains: check current membership/block/DM authorization, ordered idempotent retries, aggregate quota admission, stream boundaries, pending deletion, expiry and cleanup reconciliation, tombstone retention, browser accessibility/rendering, and persistent-volume behavior. Desktop dependencies are installed, but the desktop TypeScript no-emit check passes; Windows WebView behavior is unverified. Android client work remains open. See [ADR 0072](decisions/0072-private-message-attachments.md).

Schema note: on 2026-12-20, migrations 0000–0051 were applied to isolated `watch_verify_20261213` and Drizzle consistency passed. The existing `watch` database remains untouched and has no Drizzle migration journal; older migration-status notes refer to it. Feature behavior still needs domain-specific verification.

Web and Tauri host streams for synchronized local files are implemented in source with owner-only publisher tokens and member subscriber tokens bound to the active UUID stream generation. Migration 0050 is applied to the isolated verification database. Verify against the isolated database and configured LiveKit service: source/session races, joining and revocation including unjoined 60-second tokens, browser/WebView capture/audio, network usage, and cleanup. Android support is not started; transcoding is deferred (ADR 0067).

The API now enforces a configured aggregate logical media-storage limit across accounts, including upload reservations, profile photos, and message attachments. Production needs `MEDIA_STORAGE_LIMIT_BYTES` set below the persistent volume capacity; temporary assembly, staging, and orphan files still require separate headroom and disk monitoring. PostgreSQL quota races and persistent-volume behavior remain unverified (ADR 0061).

Web room and direct-message histories now use one measured, variable-height virtual list that keeps rendered row count bounded, retains the focused row, follows new messages at the end, and anchors older-page prepends. Verify long-history rendering and keyboard/screen-reader behavior in the browser.

The Web home and shared app pages now use a route-aware collapsible sidebar with a narrow-screen drawer, keyboard containment, Escape dismissal, focus restoration, and unread notifications. It was rendered at 600px with the API and database ready; verify 320px, 200% zoom, RTL, desktop collapsed rail, route behavior, and coarse-pointer target sizing before calling responsive navigation complete. Navigation, auth/session actions, and account deletion now have scoped 44px coarse-pointer targets, but touch rendering remains unverified.

Private profile photos are implemented in Web/API source and across Tauri account settings, identity/sidebar, friend/search/request avatars, conversation and blocked-account lists, direct-message header/messages/search results, room pins, live voice participants, visible room members, and visible room chat/search results. Desktop avatar reads are viewport-lazy and refresh after photo changes, block/unblock actions, and page return; they use bounded authenticated Rust commands with signed-in account checks and in-memory session cookies. Photo bytes are capped and action responses are validated against the shared contract. Migration 0042 is applied to the isolated verification database. Verify PNG normalization/decoding, owner authorization, both block directions, account-switch recovery, replacement/removal races, tombstone cleanup, and filesystem recovery against PostgreSQL and a persistent volume. Android photo surfaces remain open (ADR 0056).

Room-message replies are implemented in Web/API/Tauri source. The browser and desktop composers show reply context, and both account-scoped outboxes preserve target IDs through retries. The API rechecks room membership, deletion, and bidirectional block visibility, and omits previews after a target becomes hidden. Migration 0037 is applied to the isolated verification database; verify two-account authorization, concurrent deletion/block changes, history/search previews, browser behavior, and export fidelity with PostgreSQL; Tauri compilation/runtime remains open. Direct-message replies are implemented in Web/API/Tauri source: replies require a current authorized friend conversation and a live target in that conversation, previews refresh from current target content, and browser/desktop outboxes retain reply IDs. Migration 0038 is applied to the isolated verification database; verify two-account permissions, edit/delete refresh, deleted-peer read-only history, browser behavior, and export fidelity; Tauri compilation/runtime remains open. Room-message pins are implemented in Web/API/Tauri source: only the current owner can pin/unpin, all current members see currently visible undeleted pins, and the 50-pin limit is enforced under the room lock. Desktop pin lists and owner controls refresh on room events, reconnect, and visible recovery; native verification remains open. Migration 0039 is applied to the isolated verification database; verify ownership races, block filtering, deletion cleanup, and account-deletion retention. Android pin controls remain open. Direct-message pins are now in Web/API/desktop source; Web/API/Tauri attachment source is implemented and migration 0051 is applied to the isolated verification database; runtime verification remains open; Tauri build/WebView verification and Android attachments remain open (ADR 0051–0053, 0072).

Direct-message send/read statuses now reuse existing read positions across Web/API/Tauri source: persisted outgoing messages show `Sent` and change to `Read` when the active peer's authorized sequence reaches them. Deleted peers expose no receipt. `Sent` confirms API persistence; a separate recipient-device delivery acknowledgment remains open. No migration was added. Verify two-account behavior, concurrent reads, deleted-peer suppression, PostgreSQL persistence, browser/Tauri runtime, and recovery when process-local SSE events are missed (ADR 0049).

Account deletion is implemented in web/API and Tauri source, and web/Tauri direct-message views show deleted peers as read-only. The Tauri account settings UI uses current-password and typed `DELETE` confirmation, calls a dedicated Rust command, then attempts to clear both message outboxes on this device. Migrations 0032 and 0041 are applied to the isolated verification database. Verify reauthentication, automatic owned-room handoff/deletion (room/member consequences and host-stream cleanup), hard post-deletion redirects, RESTRICT protection against hard-delete cascades, anonymized shared-history and pinned-room-message retention, private-record deletion, concurrent write/join behavior, local browser and Tauri outbox clearing, room-event revocation, and LiveKit cleanup against PostgreSQL/provider/browser/native runtimes. Tauri cleanup uses a process-local guard; if IndexedDB clearing fails, drafts may remain after restart, but the server rejects sends from the deleted account and the deleted identity cannot sign in. Android support is not started. Offline queued drafts on other devices cannot be erased remotely. See [ADR 0044](decisions/0044-account-deletion.md).

Room messages support author-only edit/delete across web/API and Tauri source. Edits mark the message, while deletes clear the stored text and preserve its sequence and retry identity; reactions are removed. Tauri relays content-free mutation wake-ups and reconciles loaded rows through authorized batches of up to 50 IDs, removing rows the current block filter no longer returns. Migration 0033 is applied to the isolated verification database, so PostgreSQL authorization/concurrency, browser behavior, and native build/runtime remain unverified. Room mention notifications are grouped per room and cannot retract an old alert for one message (ADR 0045).

Room-message search is now in web/API source. It uses a partial PostgreSQL GIN index, requires current room membership, hides blocked authors and deleted messages, and returns bounded newest-first pages; search does not change mention-read state. Migration 0034 is applied to the isolated verification database, so index planning, database authorization, and browser behavior remain unverified. Direct-message search and author-only edits/deletes are implemented in web/API source. Tauri room/direct-message search and author-only edit/delete controls are in source; native build/runtime verification and Android search remain open. The process-local search limit is not shared across API instances (ADR 0046).

Room messages now have web and Tauri account/room-scoped IndexedDB outboxes in source; the Tauri queue saves before clearing the composer, holds up to 20 messages per room and 100 per account, sends stable client UUIDs plus expected-account IDs for idempotent API replay, retries only while online and visible with exponential backoff for up to eight automatic attempts, and exposes pending status with explicit Retry/Remove actions; direct messages now have web and Tauri IndexedDB outboxes in source, scoped to the account and room/conversation, with stable client UUIDs, bounded retry, and explicit retry/remove actions. The APIs check expected account identity and make same-key/same-content retries idempotent. Migrations 0026–0027 are applied to the isolated verification database; browser and PostgreSQL behavior remain unverified (ADR 0022 and ADR 0023). Desktop outbox runtime verification and Android outbox implementation remain open. Tauri room reactions are now in source with viewport-scoped reads and 60-second visible-page recovery; native build/runtime verification and Android parity remain open.

Account session management is implemented in API/web/Tauri source: the current account can list active sessions and revoke one or all other sessions, while the current session is protected. PostgreSQL concurrency and browser behavior remain unverified. Tauri has focused session transport, Rust validation, state, and panel source; native build/runtime remain unverified. The desktop personal watchlist now searches locally by title or hostname and never examines saved URL paths or queries; desktop compilation/runtime remain unverified.

Web/API and Tauri source now consume content-free SSE wake-ups after a new message commits; both conversation members are notified, and idempotent replays do not publish again. The selected conversation fetches authorized cursor deltas, and the account stream refreshes conversation summaries. Tauri uses a shared bounded SSE parser, a Rust-held authenticated session and stream fencing; it refreshes after server connection and after matching message events. Visible polling remains recovery. Delivery is process-local, so multi-instance wake-ups and browser/PostgreSQL/Tauri runtime behavior remain unverified (ADR 0039).

Account, friend/presence privacy, private-room, profile-editing, chat and web room reactions, the web command palette, personal/room watchlists, private watch history, web playback, optional TMDB discovery, and the persistent web/API notification baseline and Tauri notification screen, command palette, and system tray exist in source. Notifications cover friend requests, direct messages, room mentions, and targeted room invitations, with read state and per-type preferences. Generic Web Push now has explicit browser opt-in, account-scoped endpoint status, and a transactional VAPID outbox; migration 0030 is applied to the isolated verification database, and PostgreSQL/provider/browser delivery remains unverified. The owner-only friend selector, recipient inbox, accept/decline flows, expiry, and block revocation are in source. Tauri friends management is also in source, including exact-username API lookup, shared friend-book validation, separate transport/list/action modules, local filtering, request actions, removals, and privacy-controlled presence/status display; the Web home previews up to four online friends from that same filtered response; desktop build/runtime remain unverified. Database/runtime verification and most of the broader product remain. Watch history is private to the signed-in account, stores source URLs that may contain sensitive query values, and records explicit local loads with available metadata; Web library videos reopen only through an exact same-origin private player route and can seek from bounded saved progress after an explicit click. The home page shows the newest three private items to signed-in users, hides on signed-out/unavailable/empty state, and reloads after tab/page visibility recovery; browser account-switch behavior remains unverified. PostgreSQL/browser seek behavior remains unverified (ADR 0059). TMDB discovery source is now present in Web/API and Desktop; the provider remains unavailable without the optional server token. Live provider, Web/Tauri and logo behavior are unverified, and commercial use needs a TMDB license. Continue web/API work as the primary path while desktop source work proceeds against stable API contracts, as described in [ROADMAP.md](ROADMAP.md).

The web PWA manifest, install icons, and offline navigation shell are implemented. Its service worker caches only a generic offline document and icon; browser installation, service-worker lifecycle, cache behavior, and offline recovery still need runtime verification (ADR 0020). The web local-player Picture-in-Picture control and hidden-tab local drift correction need browser verification. Tauri now has a capability-gated local-player PiP control and hidden-app local drift correction in source; WebView support, transitions, sync, native focus, and accessibility remain unverified. Web focused-player keyboard shortcuts and standard/WebKit wrapper fullscreen need browser verification; the iPhone native-video fallback, subtitle presentation, and mobile playback input/touch behavior need device verification; Tauri owner playback/seek and local fullscreen shortcuts remain unverified for native focus and accessibility. Room/direct-message typing-indicator expiry/accessibility and browser connection-estimate usefulness need browser verification; Tauri room-chat event stream, typing, and account-level direct-message event stream compilation/runtime also remain open. Web room/private-library and Tauri HLS.js adaptive modes use account quality settings and approximate browser/WebView-estimate caps when exposed; native HLS remains WebView-managed and unsupported estimates stay uncapped. Automatic camera profiles lower requested capture quality, and an off-by-default camera shutoff after a sustained very-poor estimate is implemented in web source. Capture output, estimate reliability, and shutoff timing still need browser verification (ADR 0038). Audio-only switching for mixed HLS manifests remains open: HLS.js filters audio-only variants from the quality list, and safe child-playlist switching needs VOD/live position and manifest-context verification (ADR 0036). The 533-line Tauri `api_transport.rs` has now been split into shared JSON/session transport plus focused media-transfer, event-stream, and account-deletion request modules; offline native compilation and formatting checks passed. Room chat is split into history/paging, live-update, send, reaction, and presentation modules. Direct-message DTOs and TypeScript response validators are centralized in `packages/contracts/direct-messages.ts`; desktop hooks separate workspace/conversation loading, history/polling, event lifecycle, sending, and outbox retry state; pending-message presentation, ephemeral typing state, Rust SSE framing, and HTTP transport/configuration are also separate modules. Desktop compilation/runtime and browser behavior remain open.

Web/API and Tauri source now carry a tagged local-file playback source that stores a bounded sampled fingerprint and synchronizes owner-authorized controls. Migration 0028 is applied to the isolated verification database; verify database constraints, sampled matching, browser/Tauri media support, sync drift, subtitles, and object URL cleanup. Android local-file playback is not started (ADR 0025).

Maintainability follow-through: desktop playback keeps matching, file selection, URL form state, queue transport, player presentation, and timeline controls in feature modules. `useDesktopRooms` composes separate invitation-creation and owner member/access hooks. Web screen sharing keeps local capture/publish lifecycle separate from remote screen-track subscriptions. The account session API, shared response contract, web proxy/client/state/panel, and feature styles are separate modules; Tauri session commands/validation and React client/state/panel are separate. Desktop account profile, custom-status, and presence-privacy UI/state use focused components and hooks with shared settings snapshot coordination. The desktop watchlist screen composes focused form, item-list, search, state, client, and contract modules. The API media store now separates upload/original-file handling from HLS rendition, thumbnail, and processing-artifact storage, with shared path validation and private-directory handling. The latest scan across apps/ and packages/ found no TypeScript, TSX, Rust, Dart, Swift, or CSS source file above 500 lines; continue applying the repository's responsibility rules regardless of file size.

Room voice now has a web audio panel, opt-in camera toggle with local/remote preview and Automatic/Data saver/Standard/High capture profiles, optional push-to-talk, short-lived member-authorized tokens, microphone mute/leave, remote audio, participant labels, reconnect states, autoplay recovery, microphone/speaker selection where supported, and preview-first screen sharing with optional screen/tab audio. Local screen capture/publish and remote screen-track subscriptions use separate lifecycle hooks. Push-to-talk supports pointer hold and keyboard/assistive click-to-toggle in source; browser behavior remains unverified. It requires a configured LiveKit service and browser runtime verification. API leave and owner-removal paths request LiveKit participant removal before changing membership; verify provider behavior and token revocation. When all LiveKit environment values are unset, the API skips this RPC, so credentials must remain configured while media calls may be active. Account Data Saver mapping, camera profile selection, local/remote preview, permission-free camera-device inventory, explicit switching, unplug recovery, and the 15-second optional camera shutoff need browser verification; device state, track operations, selector UI, and previews use focused modules. Web screen sharing, account-default/room-local screen-share quality targets and actual capture settings, optional screen/tab audio, and per-participant remote volume controls are in source but need browser/provider verification. The audio-only Tauri adapter is now in source, but build/runtime remain open; Tauri video/screen-share and Android adapters, E2EE assessment, shared rate limits, and runtime permission/device/autoplay/video/disconnection behavior remain open (ADR 0024, ADR 0032, ADR 0033, ADR 0034, ADR 0035, ADR 0050; issues LK-001 and LK-002).

Direct-message persistence, retry coordination, thread history, compose state, conversation list, and thread/pending-message UI now live in focused web modules. API conversation, history, and sending services are separate, and the Next.js proxy delegates request parsing, upstream transport, and safe response shaping to focused modules. Migration 0027 adds the nullable idempotency key and unique index; apply and verify it with PostgreSQL before relying on retry safety. Web and Tauri IndexedDB recovery/account switching remain unverified; Android outbox work remains open.

Web and Tauri now use shared SRT/VTT validation and conversion. Web supports local tracks; Tauri exposes local controls for loaded media. Files are limited to 5 MiB, remain on-device, and clear when the selected media changes or the player unmounts. Verify browser and Tauri WebView cue rendering, keyboard/accessibility, direct/HLS compatibility, and track cleanup; desktop build/runtime are unverified and Android remains open (ADR 0021).

The reference's local-file conversion checkbox depends on a host-local-file stream path that Watch now implements in Web and Tauri source with server-enforced LiveKit publishing authorization, lifecycle cleanup, and guest player presentation. Keep matching-local-copy playback as an available fallback. Migration 0050 is applied; verify LiveKit/runtime behavior, and desktop build before assessing conversion as a later opt-in compatibility slice with codec, resource, and dependency-size review (ADR 0067).

Room owners can edit room names and descriptions in the web and Tauri source. Migration 0019 is applied to the isolated verification database; authorization and persistence need PostgreSQL verification, and browser/native interaction remains unverified.

Room owners can remove another current member from web and Tauri source. The API removal is transactional, revokes pending targeted invitations and live room subscriptions, clears matching presence and mention alerts, and preserves chat history. Ordinary removal remains separate; web/API/Tauri room bans block both invitation join paths until an owner unbans the account (ADR 0042). Migration 0031 is applied to the isolated verification database, so ban persistence and join authorization still need PostgreSQL verification. PostgreSQL permissions, invitation cleanup, stream revocation, browser behavior, and desktop build/runtime remain unverified; see [ADR 0011](decisions/0011-room-member-removal.md).

Room owners can lock and unlock a room in web/API/Tauri source. Locking blocks new invite creation and new joins through reusable and targeted invitations while current members keep room access. Existing invitations are retained and become usable again after unlock; targeted-invitation recipients see when acceptance is paused and can still decline. Migration 0020 is applied to the isolated verification database; PostgreSQL permissions and join behavior, browser interaction, and desktop build/runtime remain unverified; see [ADR 0012](decisions/0012-room-access-locking.md).

Room owners can configure participant limits from 2 to 50 in web/API/Tauri source. The API enforces capacity on both invitation join paths and refuses to lower the limit below current membership. Migration 0021 is applied to the isolated verification database; PostgreSQL authorization/concurrency, browser interaction, and desktop build/runtime remain unverified; see [ADR 0015](decisions/0015-configurable-room-capacity.md).

Room owners can transfer ownership to another current member through web/API/Tauri source. The desktop uses a separate confirmation step, preserves room state, keeps the previous owner as a member, and removes owner-only controls from that user's view after the handoff. The API enforces the 20-room ownership limit. No migration is required; PostgreSQL concurrency, browser interaction, and desktop build/runtime remain unverified; see [ADR 0013](decisions/0013-room-ownership-transfer.md).

Room owners can list active reusable-invitation metadata and revoke links from web/API/Tauri source. The raw bearer token and stored hash are never included in the list, revocation remains available when the room is locked, and the desktop clears a matching locally displayed invite URL after revocation. No migration is required; PostgreSQL behavior, browser interaction, and desktop build/runtime remain unverified; see [ADR 0014](decisions/0014-reusable-invitation-management.md).

**Responsibility boundaries:** API playback snapshot work and queue CRUD use separate controllers and services with shared access and data helpers; friend-request transactions and friendship list/removal also use separate API services. The Friends page composes focused friend-book state, add-form, directory, and request modules; Tauri `App` composes `useDesktopSession`, `RoomChat` composes `useDesktopRoomChat` for state, transport, and recovery, and playback/queue commands and response validators use separate Rust modules. Room reactions use a focused API controller/validator/service and web proxy, with separate shared contract, state/recovery hook, and accessible presentation component. Desktop dependencies are installed; the desktop TypeScript no-emit check passes, and Tauri runtime remains unverified.

**Room passwords are implemented in web/API/Tauri source:** owners can set/change/remove them, and both invitation joins require a password for new members. Migration 0022 is applied to the isolated verification database; database authorization, browser behavior, and desktop build/runtime remain unverified (ADR 0016).

**Room activity history is implemented in web/API/Tauri source:** current members can page through recent join, leave, removal, invitation, access, ownership, password, capacity, and room-detail events. The API checks membership on each request, uses a room-bound sequence cursor, stores no message or credential content, and retains at most 500 events per room. Migration 0023 is applied to the isolated verification database; PostgreSQL authorization/retention, browser interaction, and desktop build/runtime remain unverified (ADR 0017).

**Personal room favorites are implemented in web/API/Tauri source:** each member's favorite state is stored on their own membership and returned only in that member's room summaries. Favorites sort first in room lists; migration 0024 is applied to the isolated verification database. PostgreSQL privacy/persistence, browser interaction, and desktop build/runtime remain unverified (ADR 0018).

**Room chat reactions are implemented in web/API source:** current members can toggle one of six emoji per message, see anonymous counts and their own selected state, and receive updates through the existing room SSE stream plus visible-page recovery polling. Migration 0025 is applied to the isolated verification database; database and browser behavior remain unverified. Tauri reaction UI and transport are now in source; native build/runtime remain unverified and Android UI has not started (ADR 0019).

**Duplicate-safe room-message retries are implemented in web/API source:** same-key/same-content retries return the existing message; changed content conflicts. The browser stores unsent text in a bounded IndexedDB outbox scoped to the authenticated account and room. Migration 0026 is applied to the isolated verification database; browser storage behavior and PostgreSQL authorization/concurrency remain unverified (ADR 0022).

**Duplicate-safe direct-message retries are implemented in web/API source:** the browser outbox is bounded and scoped to the authenticated account and conversation; the API checks current friendship/block permissions and expected account identity, then returns an existing message for a matching retry without creating another notification. Migration 0027 is applied to the isolated verification database. Browser IndexedDB and PostgreSQL behavior remain unverified; the Tauri outbox is now in source but its runtime is unverified, and Android outbox work has not started (ADR 0023).

| Milestone | Priority | Work and dependency |
| --- | --- | --- |
| 0 | High | Complete toolchain, local infrastructure, workspace and CI checks; Docker Desktop 29.10.2 is running with healthy local PostgreSQL/Redis containers, Native Kotlin/Compose Android tooling (SDK 36, Java 17, Gradle 9.1.0) is present (ADR 0110), and Turbo availability needs rechecking |
| 1 | High | Apply identity, social, block, custom-status, Data Saver, encrypted account-email outbox, room, chat, direct-message, notification, personal/room-watchlist, playback, watch-history, account-tombstone, room-message edit/delete migration 0033, room-message search migration 0034, direct-message search migration 0035, direct-message edit/delete migration 0036, room-reply migration 0037, direct-message-reply migration 0038, and room-message-pins migration 0039; verify same-room and same-conversation reply authorization, owner-only pinning, block filtering, the 50-pin limit, deletion cleanup and shared-pin retention, outbox replay/export fidelity, and both searches' query limits, GIN index usage, authorization/block filtering and cursor paging, plus room-search tombstone filtering, then verify account deletion reauthentication, ownership transfer, shared-history retention, private cleanup and concurrent write handling. Verify Web Push and room-ban authorization/cleanup, subscription ownership and delivery with VAPID configured, then verify account/email verification/password reset/session revocation/profile/friend/block/presence privacy and Data Saver settings, the Tauri reset-request-to-web-completion flow, outbox retries and configured Resend delivery, and known/unknown response timing distributions, membership, room name/description editing, owner member removal, room locking and invitation/join denial, capacity changes and full-room invitation joins, room password changes and protected joins, reusable and targeted invitations, room activity authorization/pagination/retention, favorite-state privacy/persistence/order, chat/reaction count and block visibility, duplicate message replay/conflict and account-switch behavior, direct-message authorization and unread-count/read-position accuracy, notification grouping/preferences/read state, room-mention filtering/clear behavior, and targeted room-invitation permissions/expiry/block cleanup, watchlist limits/permissions, history ownership/progress/500-row retention/removal/clear, playback and queue behavior against PostgreSQL |
| 2 | High | Review account-blocking and privacy behavior with separate users; verify request prevention, relationship cleanup, DM revocation, custom-status visibility, and pairwise room presence/chat visibility against PostgreSQL |
| 3 | High | Verify chat push wake-ups and reconnect recovery, typing-state membership/block filtering and expiry across web and Tauri; verify friends/presence privacy and direct-message polling against PostgreSQL; verify the home online-friends preview with two accounts, block/privacy changes, and visibility recovery. The event hub is in-memory, so cross-instance push needs shared pub/sub or a durable event outbox before scaling. Typing indicators also depend on this process-local hub and use a process-local update limit (ADR 0028, 0040). |
| 4 | High | Compile and verify the Tauri client when dependency resolution is available; playback, queue, custom-status, shared Data Saver preference and user-triggered local cinema mode source is implemented; verify fullscreen at runtime and verify desktop HLS.js quality/audio controls and local playback in Tauri WebView |
| 5 | High | Verify web playback synchronization, queue, SSE, permissions, browser states and constrained-network behavior, including local-player Picture-in-Picture synchronization while the tab is hidden and owner-aware keyboard shortcuts in the focused player. User-initiated cinema mode, HLS `.m3u8` playback, and account/per-stream quality settings are in source; native-HLS browser behavior, desktop HLS.js quality/audio controls (source present, native runtime unverified), mobile quality controls, LiveKit runtime verification and desktop/mobile screen sharing remain; desktop playback remains runtime-unverified |
| 6 | Medium | The Web/API media-library slice is implemented in source with resumable uploads, owner-only personal MP4/WebM playback, and private local-filesystem storage; migrations 0045–0049 are applied to the isolated verification database, while runtime behavior remains unverified. A metadata-only processing slice now has durable jobs, owner-scoped status/retry/cancel, a BullMQ coordinator, and a separate network-disabled FFprobe processor (ADR 0062); it is disabled by default and has not been run. Verify PostgreSQL/Redis behavior, retry/cancel fencing, processor isolation, and metadata results before enabling it. Verify browser codec/seek behavior, private byte-range responses, and authenticated room sharing of owner-owned MP4/WebM assets. Room sharing is implemented in Web/API source under ADR 0057; migration 0043 is applied to the isolated verification DB; verify membership checks, queue/asset revocation, account deletion, and range playback with PostgreSQL and a browser. Tauri source now lists/cancels active upload sessions, lists/deletes owner-scoped assets, and supports native file-drop upload/resume with 4 MiB Rust-side streaming and per-part checksums. Native compile/runtime verification remains open. Web and Tauri derive a shared account/file/content UUIDv8 from exact filename/size and ordered part hashes; the API validates it before assembly. Verify lost-response recovery, cross-client exact-ID resume, account-switch rejection, API fingerprint enforcement, safe cancellation/expiry of pre-fingerprint sessions with different IDs, and same-name/same-size different-content behavior at runtime. Verify quota reservation races, transfer recovery/cancel/expiry, range downloads, filesystem permissions, deletion/reconciliation and persistent-volume behavior before deployment. Measure disk/egress cost; native original-file download is implemented in Tauri source and needs runtime verification; authenticated native library playback and a storage adapter remain open. Private HLS renditions and thumbnails are implemented in source under ADR 0063–0064; verify queue recovery/ACK fencing, processor isolation, quota accounting, private playback authorization, and browser playback before enabling processing. Private thumbnail generation is implemented in source under ADR 0064; thumbnail serving/runtime verification remains open. Approximate FFmpeg timestamp progress is implemented in source under ADR 0065; verify accuracy and recovery at runtime. Saved text-only WebVTT sidecars are in Web/API source under ADR 0058; migration 0044 is applied to the isolated verification DB; verify database quota/authorization and browser rendering. Tauri authenticated room-media streaming and saved-track selection need native support, and Android support is not started (ADR 0054). Private watch history is in web/API source; verify its migration and browser recording/removal flow. Keep isolated shared-browser infrastructure separately gated; discovery still needs a configured token and live-provider/browser verification (ADR 0005) |
| 7 | High | Build and verify the Windows Tauri client. Desktop dependencies are installed; `pnpm exec tsc --noEmit --pretty false` and the Vite production build pass. Native Tauri packaging and runtime remain unverified. `Cargo.lock` is present and offline locked cargo build passes; Windows packaging and Tauri runtime remain unverified. Verify account, profile, reset-email requests (completion remains on the web reset page), friend exact-search/list/filter/request/remove actions and privacy-controlled presence/status, notifications, command palette, system tray, room, chat, direct-message, blocking, status, personal/room watchlists, watch history, playback, and the new explicit camera and preview-first screen-share flow. Personal-watchlist and history list/add/remove/open actions are in Tauri source; camera inventory is permission-free, device selection stays available before capture, and camera/screen profiles use shared account defaults with room-local overrides. Device labels/enumeration, selected-device capture, camera/screen profile output and caps, WebView2 picker/audio, remote video, and native behavior remain unverified |
| 9–10 | High | Migration 0030 is applied; verify Web Push with configured VAPID keys and browser permissions; add native OS notifications and complete cross-platform parity, operations, accessibility, security, performance, deployment and release hardening |
| Ongoing | Medium | Maintain the existing modular boundaries: Drizzle declarations now use focused identity, auth, social, notification, room, watchlist/history, and playback modules behind a barrel; notification contracts, API validation/writer/controllers, subscription persistence, VAPID configuration, delivery sender and outbox worker, web proxy/client, feed/preferences/navigation badge, and push state are separate; PWA offline-shell and push event handlers are separate service-worker modules. web styles are ordered by feature; the room API route keeps shared transport separate from body validation and response shaping; playback separates room state, local device behavior and focused player/source/queue views; room chat and direct messages separate state/orchestration from rendering; the account screen composes profile, presence, custom status and playback components. Desktop playback/messages/app separate controllers, views and workspace shell; the command palette and tray setup are focused modules; Rust command domains and shared validation are separate. API playback and direct-message services retain transactional domain logic; room-message reads and writes now use separate services with the original room-first write lock order; auth registration/verification and login/session handling use separate API services; Tauri API origin/configuration commands and HTTP transport use separate modules; targeted-invitation issue/inbox and recipient response workflows now use separate services while shared validation, account settings, the playback SSE controller and web playback EventSource hook, account HTTP routes, discovery provider/client/mapper, room messages, email transport/outbox, password recovery and outbox encryption use focused modules. Direct-message proxy/client response contracts are shared; TMDB discovery UI contracts, data requests, proxy, details and watchlist save targets have separate modules; Tauri room chat composes separate history read, send/draft, history presentation, typing state, shared room-events stream, and indicator modules; bearer invites and targeted invitations also have separate modules; desktop Friends transport/shared-contract validation, list/polling, relationship actions, and invitation inbox state are split into feature modules; web blocked-account data/actions and presentation use separate modules; the Friends book composes separate list-polling and relationship-action hooks; room-detail snapshot mutation callbacks live outside the detail screen composer, and room-watchlist loading, add-form, and item actions use focused modules. Continue reviewing large service/state files for distinct responsibilities, following [AGENTS.md](../AGENTS.md); do not split cohesive files by line count alone. Exact friend-search privacy filtering and browser behavior remain unverified (ADR 0026). |

**HLS audio-track selection:** Web and desktop HLS.js players can list and switch among alternate audio tracks advertised by supported playlists; selections stay on the current device. Verify language labels, playlist changes, switching, and source changes in browser/Tauri WebView runtimes; native-HLS choices remain browser-managed. Audio-only fallback from mixed audio/video manifests remains open under ADR 0036.

**Account data export and deletion:** Web/API/Tauri source is implemented with shared contracts and focused per-domain services. Export uses a repeatable-read database snapshot; Tauri validates the export DTO and starts a user-triggered JSON download after a bounded native request. Deletion uses an anonymized tombstone, preserves shared history, clears private account data, requires owned rooms to be transferred first, returns distinct transfer-required and concurrent-membership conflict codes, and attempts local message-outbox cleanup from web and Tauri after server success. Migrations 0032, 0040, and 0041 are applied in the isolated verification database; the pre-existing `watch` database remains untouched. PostgreSQL feature behavior, browser, filesystem cleanup/recovery, desktop native runtime, and Tauri WebView download behavior remain open; the desktop TypeScript no-emit check passes. Failed Tauri outbox cleanup may leave drafts after restart; the server rejects deleted-account sends, and offline drafts on other devices cannot be remotely cleared.

**Direct-message edits and deletion:** Web/API source now supports author-only edit/delete, stable content-clearing tombstones, edited markers, search/unread exclusion, account-export timestamps, and content-free live reconciliation. Migration 0036 is applied to the isolated verification database. Verify PostgreSQL and browser behavior; desktop controls are in source but native build/runtime verification remains; Android support remains open (ADR 0048).


## Free feature ports, 2026-12-28

Cloud allocation, HTTPS enrollment and pinned gateway transport are in source. Live provider provisioning, network isolation and media verification remain open.

Cloud workers require an operator-built image, private routing and trusted TURN/egress services. Live provider and media verification remain open. HLS relay defaults to process-local storage and can share Redis. P2P requires Redis, secure service-worker control and usable ICE connectivity. Torrent and WebCodecs behavior remain browser-dependent and unverified. Paid gates and billing remain excluded.

Shared-browser duration, display presets and approved cloud profile selection are implemented in the API and Web start panel. Apply migrations 0105 and 0106 before deployment. Live cloud and media behavior remains unverified.

Room capacity can be set to 150 in source. Apply migration 0107 and coordinate client releases before using larger rooms. Live load and relay throughput remain unverified.
