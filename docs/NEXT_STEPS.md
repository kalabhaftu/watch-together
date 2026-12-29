# Next steps

**Admin workspace redesign**

Verify admin navigation, overview loading and existing management forms at desktop and mobile widths with an authorized account.

Verify the updated Android discovery pagination, library actions, screening and invitation cards, and notification settings on a narrow physical device.

Verify Android HLS conversion, seek and pause recovery, and screen-audio gain on physical devices with authorized room participants.

Verify Android browser display selection against servers with different allowed presets and the older-server fallback.

**Android browser start options**

Verify duration bounds, approved cloud profiles and retry behavior with a server that exposes browser options.

**Android shared media**

Verify peer file ranges and seeking, HLS relay publication and playback, and opt-in torrent playback with authorized media and separate client sessions. Verify targeted invitation revocation with a recipient account.

**Android room controls and recovery**

Verify the current room title, queue and lifecycle actions against the live API with authorized accounts. Schedule cross-client playback, calls, browser and notification checks. Configure a private keystore for a signed distribution bundle.

**Private rendition object storage**

Keep the processing volume and S3 configuration available. Schedule authorized provider verification for HLS, thumbnails, interrupted publication and cleanup.

**Private media originals in object storage**

Verify the media storage port with an authorized S3-compatible provider when runtime verification is scheduled.

**Object storage and shared-browser input**

Retain the processing volume. Schedule S3 attachment and shared-browser input verification separately when runtime verification is authorized.

**Private download cache and buffering policy**

When runtime verification is scheduled, check cache reuse, clearing, eviction and account changes on Windows, and sustained YouTube buffering in a room with the pause policy enabled.

**Android private playback picture-in-picture**

When a playable library asset is available, verify PiP entry, exit and aspect ratio on the device.

**Direct-message retention**

Apply migration 0103 only through an authorized deployment. If retention is wanted, choose the period explicitly and verify expiry, cleanup and cross-client refresh when runtime verification is scheduled.

**Android message pins and notification revalidation**

Verify shared pins with two authorized accounts, notification revalidation against the updated API and piano audio on a device. Live call and processed playback checks remain open.

**Private playback and download controls**

When runtime verification is scheduled, check Web audio switching and picture-in-picture, desktop cancellation during streaming and account changes, and gateway cleanup after a late upgrade.

**Android call recovery and shared previews**

Check call reconnection, shared-link framing, browser controls and processing updates on the installed device when it is available for interaction.

**Direct-message pins and notification revalidation**

Apply migration 0102 only during an authorized deployment. When runtime verification is scheduled, check shared pin permissions and cleanup, reconnect refresh, and notification cache isolation across account changes.

**Piano keyboard layout and focus**

Check piano rows at desktop and phone widths, play F and other shortcuts with the piano focused, and confirm fullscreen still works from its button.

**Android processed sharing and activity controls**

Verify processed sharing, browser reconnection and arcade interaction on the installed device.

**Desktop microphone level and signed installers**

When runtime verification is scheduled, check outgoing microphone level, mute and push-to-talk transitions. When signing is authorized and configured, verify the signed installer artifacts and their checksums.

**Desktop window and push-to-talk**

When native verification is scheduled, check window restoration, tray launch, shortcut conflicts, microphone permissions and release/cleanup in an installed Windows build.

**API descriptions**

Fill remaining partial operation schemas from the corresponding runtime contracts as feature work proceeds.

**Android room recovery and mobile controls**

Verify playback with an accessible supported stream and a private asset, then check room recovery with multiple accounts and native call media on devices.

**Activity stage controls and piano**

Check the activity toolbar at narrow and wide widths, play low and high piano notes across clients, and verify keyboard, touch and arcade controls in a room.

**Windows system notifications**

When runtime verification is scheduled, check notification permission, shortcut identity, account switching and toast delivery on an installed Windows build.

**Processing failure diagnostics**

When runtime verification is scheduled, check the admin-only breakdown against current failed jobs and confirm access is denied to non-admin accounts.

**Release preparation**

When authorized, dispatch the packaging workflows and inspect their artifacts. Installation and activation require separate verification and approval.

**Processed room media and export contracts**

When runtime verification is scheduled, check HLS-only room sharing and rendition removal across Web and desktop. Validate versioned export responses against the published schemas.

**Desktop room recovery and private playback**

When runtime verification is scheduled, check room event reconnects, queue moves, presence lease cleanup and privacy, and private-library HLS in the native client.

**OpenAPI coverage**

Continue filling explicitly partial operation schemas from their runtime contracts as those domains change.

**Android chat, playback and watchlist parity**

When runtime verification is scheduled, check multi-file uploads, moderation, PiP, source search and conditional watchlists against the updated API.

**Readiness and upload coordination**

When runtime verification is scheduled, check configured Redis outage behavior, concurrent upload recovery and room presence privacy.

**Private playback and message recovery**

When runtime verification is scheduled, check HLS playback for processed non-native uploads, partial message pages and room reaction recovery after reconnect.

**Queue controls and recovery**

When runtime verification is scheduled, check concurrent queue revisions, canceled media attempts and supervisor-confirmed browser termination. Update the supervisor before the API when deploying the status endpoint.

**Database pool monitoring and browser termination audit**

When runtime verification is scheduled, check the instance-local pool counters and pending audit completion after idle or permission-driven browser shutdown.

**Unified notification preferences and admin activity**

When runtime verification is scheduled, check preference persistence, the active-room window, call recovery and upload completion during expiry cleanup.

**Android room and client parity batch**

Verify stage transitions, keyboard layout, expanded pane resizing, direct-message socket fallback and the updated account, discovery, invitation and watchlist flows on devices.

**Configurable HLS targets and conditional watchlists**

When runtime verification is scheduled, check a custom bitrate profile and authorized watchlist 200/304 responses across changes and account switches.

**Discovery privacy and realtime recovery**

Apply migration 0101 before releasing the API. Verify opt-out and recent-participant behavior, export v10, and Socket.IO recovery from SSE during a later authorized runtime check.

**Low-bandwidth connection handling**

Verify offline shell recovery in a browser when interactive verification is scheduled. Review other API routes for compression safety before enabling additional response compression.

**Android adaptive room navigation**

Inspect the installed room navigation at phone and expanded widths with different font scales.

**Android deletion schedules and browser search**

Verify scheduling and cancellation against the updated API and verify both search providers in a live shared-browser session.

**Media processing host preflight**

Run the read-only preflight on the Compose host, then follow the authorized activation and upload verification procedure in [the media processing runbook](../deploy/media-processing/README.md).

**Adaptive room toolbar labels**

Review the room toolbar during a call at the browser zoom in use. See [ADR 0265](decisions/0265-adaptive-room-toolbar-labels.md).

**Room toolbar and catalog artwork**

Manually review the room toolbar with an active call at narrow and wide widths, and check catalog loading on a slow connection. See [ADR 0264](decisions/0264-room-toolbar-and-catalog-artwork.md).

**Shared browser viewport and startup**

Verify the pinned worker with both managed extensions installed, confirm no startup help tab remains, and check fullscreen fit and public-site navigation on an authorized environment. See [ADR 0263](decisions/0263-shared-browser-viewport-and-startup.md).

**PostgreSQL transaction query ordering**

Verify the affected flows after an authorized release. Check for overlapping-query warnings with suitable diagnostics if they recur.

**Android microphone level**

Verify attenuation, mute, push to talk, reconnect and optional screen audio with a second participant.

**Private media recovery tooling**

Rehearse a paired database and media backup and isolated restore using [the recovery runbook](DATABASE_RECOVERY.md). Verify references, permissions and representative media before cutover.

**Web private-library drag and drop**

Verify a dropped video, invalid and multiple-file drops, and the keyboard file picker in supported browsers.

**Private media deletion schedules and HLS stream copy**

Apply migration 0100 before deploying the API. Verify owner authorization, cancellation before claim, retry after interrupted deletion, and stream-copy fallback on representative media in an authorized environment. See [ADR 0258](decisions/0258-private-media-deletion-schedule.md) and [ADR 0259](decisions/0259-hls-stream-copy-eligibility.md).

**Android recent participants**

Verify the Recent tab with two accounts, including privacy changes, blocks and friend requests after migration 0098 is applied.

**Low-bandwidth HLS profiles**

Apply migration 0099 before processing new profiles. Verify a new transcode, HLS playback and audio switching on each client under constrained bandwidth. See [ADR 0256](decisions/0256-low-bandwidth-hls-profiles.md).

**Android shared-browser touch input**

Verify gestures, remote coordinates and release on control loss against a live gateway.

**Android public browser gateway**

Configure the API public gateway origin and verify join, renewal, control and media against the deployed gateway on Android. See [ADR 0252](decisions/0252-desktop-shared-browser-viewer.md).

**Recent participants**

Apply migration 0098 and verify co-presence, privacy changes, blocking and cleanup with two accounts. See [ADR 0254](decisions/0254-recent-participants.md).

**Web microphone level**

Verify attenuation, mute, push to talk, device switching and reconnect during a live call. See [ADR 0255](decisions/0255-web-microphone-level.md).

**API call, social and administration schemas**

Inspect these operations in the served OpenAPI document during the next authorized staging verification. Continue documenting other partial operations. See [ADR 0253](decisions/0253-call-social-admin-openapi.md).

**Android cached-session and chat focus**

Verify automatic session recovery after a sustained outage and account changes. Live incoming-camera voice priority still needs a multi-participant call.

**Android incoming camera voice priority**

Verify camera subscription restoration, new publications, reconnects and voice continuity in a live call.

**Desktop shared-browser viewer**

Verify the native viewer on Windows against authorized staging, including relay video, audio, control assignment, renewal and disconnect cleanup. Configure the API gateway public origin first. See [ADR 0252](decisions/0252-desktop-shared-browser-viewer.md).

**Android automatic audio fallback**

Verify slow-link switching, recovery, position, pause state and manual overrides on a device. Android link estimates may differ from internet throughput.

**Watchlist OpenAPI**

Inspect the served watchlist schemas. See [ADR 0250](decisions/0250-watchlist-openapi.md). See [ADR 0250](decisions/0250-watchlist-openapi.md).

**Web voice priority**

Verify opt-in camera subscription recovery during a live call. See [ADR 0248](decisions/0248-web-voice-priority.md).

**Watch-history OpenAPI**

Inspect served watch-history schemas. See [ADR 0249](decisions/0249-watch-history-openapi.md).

**Android system status bar and outbox recovery**

Confirm system-bar appearance on an unlocked device and verify queued messages after an account-service outage or account switch.

**Discovery OpenAPI coverage**

Inspect the served discovery OpenAPI operations and continue remaining operation schemas as needed.

**Web automatic audio fallback**

Verify opt-in switching and recovery with a supported first-party HLS playlist and browser network estimates. See [ADR 0246](decisions/0246-web-automatic-audio-fallback.md).

**Android shared-browser media progress**

Verify video stalls, recovery, input gating and reconnect on an unlocked device with a live browser session.

**Account audio-only playback preference**

Review migration 0097 and coordinated client rollout. Verify first-party audio playback, overrides, recovery and data use on Web, desktop and Android. See [ADR 0245](decisions/0245-account-audio-only-preference.md).

**Web outbox identity recovery**

Verify queued messages resume after an account-service outage without a browser connectivity change. See [ADR 0243](decisions/0243-web-outbox-identity-recovery.md).

**Shared-browser media recovery**

Verify transient WebRTC errors, frozen streams and recovery after tab visibility changes in a live room. See [ADR 0242](decisions/0242-shared-browser-media-recovery.md).

**Android shared-browser credential renewal**

Verify transient renewal failures, grant expiry and controller changes on a live room session.

**Web installation guidance**

Verify install, dismissal and standalone launch over HTTPS in supported browsers. See [ADR 0241](decisions/0241-web-install-guidance.md).

**Desktop completion and SSE schemas**

Verify desktop queue transitions and final pause in a live room. Inspect served OpenAPI and confirm event payloads during reconnect. See [ADR 0240](decisions/0240-desktop-completion-and-event-schemas.md).

**Android playback completion**

Verify queue advancement, final-item pause and lost responses with multiple members. Install the latest APK when ADB reconnects.

**Shared-browser credential renewal**

Verify transient failures, expiry, role changes and reconnect with a live room session. See [ADR 0239](decisions/0239-shared-browser-credential-renewal.md).

**Web playback completion**

Verify native and YouTube queue advancement, final-item pause, stale revisions, unavailable items and per-device consent with multiple room members. See [ADR 0238](decisions/0238-web-playback-completion.md).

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

Confirm structured error events reach the restricted service logs and retention is configured. See [ADR 0217](decisions/0217-http-error-events.md).

**Android API version**

Verify Android requests and private media against the released `/v1` API. The deployed server currently returns 404 for the versioned liveness route and 200 for the legacy route. See [ADR 0216](decisions/0216-versioned-client-transports.md).

**Android camera capture quality**

Verify account defaults, camera selection, automatic profile changes and manual overrides with a live call on an unlocked device.

**API schema coverage**

Extend remaining operation schemas alongside feature work. Message routes now have request and response descriptions.

**Web performance**

Record representative device and network measurements alongside the new asset budgets. See [performance](PERFORMANCE.md).

**Database recovery**

Perform an isolated restore exercise and document recovery time. Private media requires a separate recovery plan. See [recovery instructions](DATABASE_RECOVERY.md).

**Shared rate limits**

Verify cross-instance limits and Redis outage recovery in an isolated environment. See [ADR 0211](decisions/0211-shared-api-rate-limits.md).

**CI builds**

Review the first GitHub workflow runs and resolve any platform build or security findings. Signed releases require separate configuration. See [CI](CI.md).

**API documentation**

Extend request, response and query schemas for remaining operations alongside feature work. Streaming responses need additional descriptions. See [ADR 0209](decisions/0209-generated-openapi.md).

**Desktop notifications**

Interactive verification of media and security alerts and export v9 remains open. See [ADR 0208](decisions/0208-desktop-notification-parity.md).

**Android push delivery**

Configure matching Firebase client and server settings and apply migration 0094. Verify delivery, token rotation and sign-out cleanup on a device. See [ADR 0207](decisions/0207-android-push-backend.md).

**Room chat retention**

Apply migration 0095 before enabling the optional retention setting. Verify reported-message preservation and attachment cleanup in an isolated environment. See [ADR 0206](decisions/0206-room-chat-retention.md).

**Operational retention**

Verify outbox cleanup with configured retention periods and terminal and pending rows in an isolated database. See [ADR 0205](decisions/0205-operational-outbox-retention.md).

**Android room mention suggestions**

Verify mention selection, caret placement and keyboard behavior on the unlocked device.

**Notification staging release**

The new API and Web builds are staged and migrations are applied. Activation remains pending after execution-policy rejection. Preserve previous overrides for rollback and verify readiness and notification behavior after activation. See [ADR 0204](decisions/0204-notification-staging-release.md).

**Android account-security notifications and export**

Verify password and email change alerts, preference updates and version 9 export against an updated API. See [ADR 0203](decisions/0203-account-security-notifications.md).

**Account security notifications**

Apply migration 0093 before activating the API release. Verify account-event notification delivery after credential changes and session revocation. See [ADR 0203](decisions/0203-account-security-notifications.md).

**Android media-processing notifications and export**

Verify the media preference, completion notification navigation and version 8 export against an updated API.

**Media processing notifications**

When the isolated processor can be built within the download budget, verify completion, preference changes, push delivery and deletion on staging. Apply migration 0092 before activating the new worker. See [ADR 0202](decisions/0202-media-processing-notifications.md).

**Android shared-browser navigation**

Verify address entry, back, forward and refresh against the staging browser from a signed-in Android device.

**Staging Web room calls**

Verify physical microphone and speaker behavior, screen sharing with explicit permission, direct calls and network recovery. See [ADR 0201](decisions/0201-staging-room-call-verification.md).

**Android notification navigation**

Verify background notification delivery, tap destinations, read state and account switching on a signed-in device.

**Android host-stream joining**

Verify automatic joining, manual disconnect and switching between matching local playback and host playback with a second account.

**Media processing staging**

Build the isolated processor images when the required download is authorized. After checking service health, enable processing on staging and verify upload, HLS playback, cancellation and cleanup. Disable the flag if a gate fails. See [ADR 0200](decisions/0200-media-processing-dispatch.md).

**Shared-browser staging verification**

Verify audible output and effective extension filtering on the active release. Continue the core Web/API port and retain the staging rollback artifacts. See [ADR 0199](decisions/0199-staging-port-and-browser-navigation.md).

**Android network and backup security**

Verify device connectivity to the fixed HTTPS VPS using system trust and confirm backup exclusions on supported Android versions.

**Android room chat and player layout**

Review the player-to-chat spacing, host-stream settings access and composer on the physical phone.

**Android room stage navigation**

Review toolbar sizing and stage switching on the physical phone, including room tools and the guided tour.

**Android activity artwork**

Review the new catalog illustrations in the room picker and activity lobby on the physical device.

**Shared contract production builds**

Retain the Linux production build check when changing shared contract imports. See [ADR 0198](decisions/0198-shared-contract-bundler-resolution.md).

**Android event stream recovery**

Verify direct-message list recovery after disconnection, including access revocation and incomplete event delivery.

**Android automatic playback quality**

Check room and library playback with low-bandwidth networks, account modes and manual quality overrides.

**Android playback clock and ordering**

Exercise synchronized playback across clients with delayed responses and reconnects.

**Web DASH data saver**

Verify account modes, network transitions and manual overrides with multi-resolution DASH manifests. Check behavior when no track meets the cap. See [ADR 0197](decisions/0197-web-dash-data-saver.md).

**Android system status bar and room playback fallback**

Visually confirm the platform-default status bar and display cutout spacing on the unlocked device. Check original-file fallback and retry with an unavailable HLS stream in a synchronized room.

**Web event stream recovery**

Verify terminal stream failures, reconnection and missed-message recovery with multiple accounts. Check visibility and access revocation during a pending retry. See [ADR 0196](decisions/0196-web-event-source-recovery.md).

**Web room private HLS fallback**

Verify failed HLS playback, original-file fallback, seeking and synchronization with multiple room members. See [ADR 0195](decisions/0195-web-room-private-hls-fallback.md).

**Stable room media source selection**

Verify queue selection before and after processing completes, including reconnect and reselect across clients. Review the rollout note for existing playback rows. See [ADR 0194](decisions/0194-stable-room-media-source.md).

**Web playback clock and ordering**

Verify initial-load races, reconnection and clock estimates under asymmetric or slow network conditions. See [ADR 0193](decisions/0193-web-playback-clock-and-ordering.md).

**Desktop room read receipts**

Verify focused-window and scroll behavior, account changes and live read counts with two accounts. See [ADR 0192](decisions/0192-desktop-room-read-receipts.md).

**Desktop HLS audio only**

Verify audio output, switching tracks, video restoration, paused state, seeking and room synchronization in the native WebView. Measure network use. See [ADR 0191](decisions/0191-desktop-hls-audio-only.md).

**Desktop private HLS playback**

Verify native WebView loading, seeking, audio tracks, original-file fallback and access revocation for library and room-shared videos. See [ADR 0190](decisions/0190-desktop-private-hls.md).

**Android shared-browser start recovery**

Verify a lost start response, retry with the same display preset, and restoration after activity recreation. Check that changing the preset creates a new request. See [ADR 0189](decisions/0189-web-shared-browser-start-replay.md).

**Shared-browser start replay**

Verify lost start responses, retries after rate limits and simultaneous starts in staging. See [ADR 0189](decisions/0189-web-shared-browser-start-replay.md).

**Web settings and subtitle navigation**

Verify room settings links and cover display for owners, moderators and members. Verify subtitle search, imports and return navigation for library and queue destinations. See [ADR 0188](decisions/0188-web-room-settings-navigation.md).

**First-party HLS audio only**

Review migration 0091 and verify single-track and multi-track playback, seeking, pause/resume, track selection and room synchronization on Web and Android. Check Android network use in audio-only mode. Reprocess existing single-track assets where needed. See [ADR 0185](decisions/0185-first-party-hls-audio-only.md).

**Shared room and social limits**

Verify per-scope bucket expiry, reset, capacity and Redis failure behavior across API replicas. See [ADR 0184](decisions/0184-shared-room-social-limits.md).

**Shared-browser overlapping grants**

Verify concurrent tabs, grant rotation, idle identity retirement and permission revocation in staging. Exercise the grant and gateway connection limits. See [ADR 0183](decisions/0183-shared-browser-overlapping-grants.md).

**Shared-browser credential renewal**

Verify control assignment and revocation, grant expiry renewal, and media recovery on Web and Android with two accounts. Check same-account tabs with overlapping grants. See [ADR 0180](decisions/0180-browser-credential-renewal.md).

**Playback request replay**

Apply migration 0090 in the verification environment and check lost responses, permission revocation, conflicting IDs and concurrent requests. See [ADR 0175](decisions/0175-playback-request-replay.md).

**Room chat read receipts**

Apply migration 0089 in the verification environment. Verify read ordering, unread counts and block filtering across accounts and devices, including Android. Check Android history retention, scroll position and jump-to-latest behavior while switching tabs. Verify the Web author receipt display under [ADR 0187](decisions/0187-web-room-read-count-display.md). See [ADR 0173](decisions/0173-room-message-read-positions.md).

**Room covers**

Verify the Web cover settings link and preview in room settings. Apply migration 0088 in the verification environment and check owner changes, member access, nonmember denial and quota accounting. See [ADR 0171](decisions/0171-room-cover-images.md) and [ADR 0188](decisions/0188-web-room-settings-navigation.md).

**Room moderator verification**

Verify the Web moderation link in room settings. Apply migration 0087 in the verification environment and check owner assignment, moderator restrictions, removal, bans, message deletion and ownership handoff. Android source now includes moderator controls.

**Scope**

Keep Stitch-only ideas deferred for the owner's later decision. Continue master-brief requirements and the agreed WatchParty port. See the [Stitch inventory](STITCH_WEB_GAPS.md).

**Web subtitle import navigation**

Verify subtitle search links in the media library and room queue interfaces, provider configuration, explicit imports, quota failures and destination authorization in staging. See [ADR 0169](decisions/0169-web-subtitle-import-screens.md) and [ADR 0188](decisions/0188-web-room-settings-navigation.md).

**Friends-only room settings**

Verify the join-settings link from room settings. Apply migration 0086 in the verification environment and verify both invitation paths, guest revocation and ownership transfer.

**Stage the current API before browser diagnostics**

Review and apply the pending database migrations with a backup and rollback plan, then stage the API and confirm room deletion. The current staging API at `9f243ea` returns 404 for the deletion route. Resume browser media and controller checks after the preflight passes.

**Shared-browser capacity verification**

In staging, fill the configured session pool, confirm the Web capacity message, and verify failed-start cleanup and successful retry after stopping a session. Check Docker worker exhaustion and cleanup failure separately.

**HTTP metrics verification**

Verify admin authorization, instance and Redis cluster metrics, and the page at /admin/http-metrics. Add the overview navigation link when integrating Web navigation. See [ADR 0165](decisions/0165-web-http-metrics.md).

**Subtitle search integration**

Configure the optional provider and signing keys in the API environment and verify search, downloads and authorized imports against OpenSubtitles. Connect the Web subtitle interface to the typed search and import client. See [ADR 0164](decisions/0164-subtitle-search.md).

**Processed audio and operational verification**

Apply migration 0085 in the verification environment before deploying the updated media pipeline. Verify multi-track FFmpeg output, private and room playback, and audio selection. Verify desktop account switching during media operations and Redis cluster metrics during replica and connection changes. See [ADR 0163](decisions/0163-multiple-hls-audio-tracks.md), [ADR 0162](decisions/0162-desktop-library-account-binding.md) and [ADR 0161](decisions/0161-cluster-http-metrics.md).

**Core verification and reference gaps**

Verify desktop library and room-queue subtitle mutations against the updated API and exercise native playback refresh. Verify restricted metrics authorization and time-series behavior in staging. Review remaining reference gaps by user value, including device-side source-audio conversion, subtitle search, social integrations and interactive media cards. See [ADR 0157](decisions/0157-desktop-library-subtitle-management.md) and [ADR 0158](decisions/0158-http-metrics-time-series.md).

**Shared-browser follow-up**

Investigate public Web asset loading and the intermittent destination-unavailable response without weakening egress rules. Align the staging API release with the room-deletion route before repeating the two-account diagnostic. Verify audible output, filtering and permission-change recovery. Verify native subtitle mutations before releasing desktop changes. See [ADR 0156](decisions/0156-browser-second-account-video.md).

**Desktop sharing and browser navigation**

Verify native room sharing and playback with a second account. Investigate intermittent destination-unavailable responses without weakening egress policy. Verify audio, filtering and live second-account control. Verify shared upload and history limits across API replicas and Redis outages. See [ADR 0150](decisions/0150-desktop-room-library-sharing.md) and [ADR 0152](decisions/0152-browser-navigation-diagnostic.md).

**Android live verification**

Verify the latest YouTube browse and queue import flows against the configured provider, including failures and revision conflicts. Exercise foreground alerts with a second account, then verify calls, screen sharing, playback and PiP with device consent. Check system insets on additional cutout configurations.

**Administrative audit and desktop room picks**

Apply migration 0084 before staging the new indexes and verify audit authorization and pagination in PostgreSQL and Web. Verify desktop pick editing, revision conflicts and queue suggestions in the native client. See [ADR 0148](decisions/0148-administrative-audit-history.md) and [ADR 0149](decisions/0149-desktop-room-media-picks.md).

**Browser input and desktop room media**

Verify live input from a second browser account, audio and filtering. Verify room-shared video and subtitle playback in the native WebView, including access revocation. Desktop share creation needs a native authentication design. See [ADR 0146](decisions/0146-shared-browser-controller-smoke.md) and [ADR 0147](decisions/0147-desktop-room-private-playback.md).

**Media upload limits**

Verify concurrent uploads, limit expiry and Redis outages across API replicas. Confirm cancellation and deletion remain available during outages. See [ADR 0145](decisions/0145-shared-media-upload-limits.md).

**Web shared-browser follow-up**

Verify audible output, effective filtering and controller assignment with two accounts. Check the selected relay under ordinary client networking without the diagnostic SSH tunnel. See [ADR 0144](decisions/0144-web-room-browser-playback.md).

**Social limits and desktop title colors**

Verify Redis expiry, outage behavior and concurrent search and friend requests across API replicas. Verify title color rendering and updates between Web and desktop. See [ADR 0142](decisions/0142-shared-social-search-limits.md) and [ADR 0143](decisions/0143-desktop-room-title-colors.md).

**Shared room media limits**

Verify token limits, membership changes and Redis failure behavior against LiveKit and multiple API replicas. Confirm stream stop remains available during Redis failures. See [ADR 0141](decisions/0141-shared-room-media-limits.md).

**Shared chat limits**

Verify Redis expiry, outage handling and concurrent message limits across API replicas. See [ADR 0140](decisions/0140-shared-chat-limits.md).

**Shared-browser follow-up**

Verify audible output, effective filtering and multi-user controls in an external browser. The isolated Web adapter probe decoded video over a UDP relay on the VPS. Investigate the in-app browser failure if it reproduces in a WebRTC-enabled client. See [ADR 0139](decisions/0139-shared-browser-external-media.md).

**Shared-browser administration health:** Verify the restricted Web view and supervisor preflight after a coordinated API and supervisor release. See [ADR 0138](decisions/0138-admin-shared-browser-health.md).

**Private subtitle playback verification**

Verify saved-track selection, switching, unauthorized access and playback on Web, desktop WebView and a physical Android device. Verify desktop range seeking and account switching. See [ADR 0137](decisions/0137-desktop-private-library-playback.md). See [ADR 0133](decisions/0133-private-library-subtitle-content.md).

**Android verification**

On the connected device, verify narrow room layout, activity interactions, direct calls, playback, screen sharing and shared-browser controls against a second account. Check status-bar insets on other cutout configurations, fresh sign-in persistence and version 7 export delivery.

**Direct-call verification**

Verify Web and desktop call controls, incoming-call presentation and missed-call notifications with two accounts. Verify Android on a physical device. Apply migration 0082 and verify authorization, provider cleanup and multi-device calls in the target environment. See [ADR 0132](decisions/0132-direct-calls.md).

**Shared access limits:** Verify Redis expiry, failure behavior and concurrent password attempts across replicas. Guest, password, short invitation and presence limits use Redis when configured. Other room and social write limits remain process-local. See [ADR 0134](decisions/0134-shared-guest-and-room-access-limits.md).

**Realtime verification:** Verify room and direct-message wake-ups across API replicas, membership/block revocation, Redis reconnects, room stream retries and polling recovery. See [ADR 0130](decisions/0130-redis-realtime-events.md).

**Shared-browser staging follow-up:** Verify audible output and effective filtering in an external browser. The supervisor private worker and public signaling smoke passed. Coordinate migration 0080 and the API/Web release before enabling display presets.

**YouTube quota verification:** Verify Redis-backed counters across API replicas, Pacific-day rollover and fail-closed behavior during Redis outages.

**Web room follow-up:** Verify full multi-device local-file playback and embedded YouTube playback in a browser that can load the YouTube player API. The preview browser reported that the API could not be loaded. Two-guest presence, typed mentions, shared file names and fingerprints, YouTube search, discovery and queue import, and fullscreen with chat shown and hidden were verified locally.

**Android verification follow-up:** Verify screen-share audio with a second participant, including microphone mute and background behavior. The VPS returned 404 for deletion of the private Android device verification room. Remove it once a server with the deletion route is available.

**Web Push receipt verification:** Apply migration 0081 before the updated API. Verify multi-device retry, claim expiry, unsubscribe during delivery and recovery after a failed receipt write. Provider acceptance cannot be atomic with the database receipt.

**Shared-browser filtering and pointer verification:** Staging confirmed navigation, TURN media and outgoing pointer, wheel and button packets. A visible pointer effect and effective filtering remain unverified. A proxy response was temporarily unavailable. Aggregate egress diagnostics now distinguish DNS failures from policy denials. Inspect future reports without logging destinations. Verify timeout recovery during an interrupted connection.

**Private media queue verification:** Verify that an owner cannot remove the loaded private item or directly load a private URL, and can remove the item after switching sources.

**Android device verification:** On the connected physical device, verify guest playback permissions, local-file selection and queueing, public video directories, YouTube imports, browser navigation, chess orientation, card actions, multiplayer synchronization and visual appearance against Web. Exercise calls, PiP and screen sharing with configured services.

**Remote queue list verification:** Verify CORS, timeout, redirect rejection, size limits and preview confirmation with a controlled HTTPS text endpoint.

**Shared-browser follow-up:** Staging Chromium displayed the requested remote page and stopped cleanly. Verify audible output and effective filtering. Apply migration 0080 and release the supervisor, API and Web together before verifying display presets.

**Room title color verification:** Apply migration 0079 before starting the updated API. Verify owner permissions, reset, contrast and cross-member updates.

**Viewer playheads verification:** Verify opt-in, position updates, revision changes, opt-out and member removal with two accounts. Verify sharing and failure recovery across API replicas using Redis. Reports expire after 15 seconds.

**Temporary room verification:** Apply migration 0078 before starting the updated API. Verify promotion versus expiry, access and external cleanup on the target environment.

**Room deletion verification:** Verify owner confirmation, concurrent ownership changes, notification removal and LiveKit/shared-browser cleanup in the target environment.

**Room media picks verification:** Apply migration 0077 before starting the updated API. Verify owner edits, concurrent changes, deleted picks and member queue suggestions.

**Private room link verification:** Apply migration 0076 before starting the updated API. Verify ownership, uniqueness, membership, login return and clipboard behavior.

**Room playback activity verification:** Apply migration 0075 before starting the updated API. Verify room authorization, event ordering, coalescing and Web timeline pagination and scrolling.

**Room chat timestamp verification:** Apply migration 0074 before starting the updated API. Verify opt-in, offline retries, visibility and deletion against the target environment.

**Administration verification:** After applying migration 0073, verify restricted user and room actions, existing-member behavior, flag enforcement and audit records. No deployment was performed.

**Administration health and storage verification:** Apply migration 0072 in the intended environment, configure matching API/worker hard caps, and verify live health, audit and quota behavior. No deployment was performed.

**Browser administration verification:** After applying migration 0071 in the intended environment, verify restricted access, audited termination, grant revocation and recovery. No deployment was performed for this change.

**Web playback fallback staged:** The Web client now attempts playback on loaded metadata/data for live Neko streams that may not emit canplaythrough. The VPS Web release was built and activated with a rollback override. Public Web/API health and signaling smoke passed (WebSocket 101), with the disposable session cleaned up. Headless Chromium video and audio-track reception, local unmute, navigation input acknowledgement, and two-account controller revocation and member removal have since passed on the VPS. Audible output, resulting remote navigation and effective filtering remain open.

**Shared-browser access:** The staging flag is enabled for all authenticated room owners and members, subject to room permissions and the single-worker limit. There is no account allowlist. The public IP is not a security boundary. Effective browser playback and filtering still require external verification.

Install the native Android debug APK on a physical device for UI comparison, account flows, playback, PiP, calls, screen sharing, shared-browser media and notifications. Verify room activities and subtitle uploads against the configured API. Platform administration remains Web-only. See the Android section of the feature matrix for remaining gaps.

**Room chat clearing and browser readiness:** Verify owner-only bulk clearing, attachment cleanup and concurrent writes. Verify the supervisor extension manifest check on the VPS and confirm actual filtering before public enablement.

**Current verification:** Verify emoji insertion and low-memory mode interactively on Web and desktop where applicable. Stage the shared-browser supervisor policy verification and exercise worker startup, media, policy enforcement and cleanup before enabling public access. Platform administration stays Web-only.

**Chat links:** Verify link navigation, punctuation and native browser opening in the target clients. See [ADR 0105](decisions/0105-chat-https-links.md).

**YouTube browsing and subtitle URLs:** Verify restricted-key provider access, authorization, limits, playlist pagination, selection and local cross-origin subtitle loading. See [ADR 0102](decisions/0102-youtube-playlist-browsing.md), [ADR 0103](decisions/0103-youtube-keyword-search.md) and [ADR 0104](decisions/0104-local-subtitle-urls.md).

**Pasted queue import:** Verify authorization, capacity, revision conflicts and uncertain responses in the target runtime. See [ADR 0101](decisions/0101-pasted-queue-import.md).

**Help and diagnostics:** Add Help and connection links to the redesigned Web navigation when its owner integrates them. Verify public page rendering and native diagnostics. See [ADR 0100](decisions/0100-help-and-connection-diagnostics.md).

**Local catch-up and chat sounds:** Verify seekability, provider event ordering, autoplay and background audio activation on Web and desktop. See [ADR 0098](decisions/0098-local-playback-catch-up.md) and [ADR 0099](decisions/0099-background-room-chat-sound.md).

**Active invitation details:** Verify owner authorization, expiry, revocation and legacy fallback in the target runtime. See [ADR 0097](decisions/0097-active-invite-guest-details.md).

**Desktop room details:** Verify invitation limits, queue reorder conflicts and screening room selection in the native app. See [ADR 0096](decisions/0096-desktop-guest-and-queue-parity.md).

**Desktop guest access:** Verify invite creation, viewing, password handling, promotion, upgrade, verification and local cleanup in the native app. Verify selected queue playback and revision conflicts. See [ADR 0096](decisions/0096-desktop-guest-and-queue-parity.md).

**Catalog room creation:** Verify title prefill, sign-in redirects and playable-link validation in Web and desktop. See [ADR 0095](decisions/0095-create-room-from-catalog.md).

**Genre browsing:** Verify movie and TV genre lists, pagination and unavailable states with a configured TMDB token on Web and desktop. See [ADR 0094](decisions/0094-discovery-genre-browsing.md).

**Report escalation:** Apply migration 0067 and verify owner escalation, administrator access, decisions and export v6. See [ADR 0092](decisions/0092-platform-report-escalation.md).

**Administration overview:** Configure authorized account UUIDs only on the API host and verify access denial, eligibility and aggregate values. See [ADR 0090](decisions/0090-restricted-admin-overview.md).

**Room message reports:** Apply migration 0066 to the intended database and verify member visibility, owner-only review, duplicate submissions, pagination and account export v5. See [ADR 0089](decisions/0089-room-message-reports.md).

**Shared-browser staging:** Verify active extension filtering, comprehensive isolation, revocation and the public end-to-end flow. The uBlock manifest is present, and isolated TURN media and basic proxy/cleanup checks passed. Staging is enabled for authorized room members; production verification remains open. See the [recovery runbook](../deploy/shared-browser/VPS_RECOVERY.md).

**Desktop parity:** Verify native permissions, reaction and queue refresh, screening creation/RSVP/calendar download, account email requests and subtitle display. Shared-browser embedding needs a dedicated native transport design and security review. See [ADR 0087](decisions/0087-desktop-feature-parity.md).

**Direct-message reactions:** Apply migrations 0064-0065 to the intended database. Verify conversation authorization, concurrent toggles, deletion, reconnect and export v4. See [ADR 0086](decisions/0086-direct-message-reactions.md).

**Account email changes:** Apply migration 0063 to the intended database and configure email delivery. Verify confirmation, session revocation, duplicate addresses and expired links. See [ADR 0085](decisions/0085-account-email-change.md).

**Create a room with a screening:** Verify local time conversion, partial failures and uncertain responses in the Web flow. See [ADR 0084](decisions/0084-create-room-with-screening.md).

**Room chat moderation:** Apply migration 0062 before starting the updated API. Verify owner permissions, disabled-chat posts and edits, message tombstones, attachment cleanup and Web refresh. See [ADR 0083](decisions/0083-room-chat-moderation.md).

**Shared-browser follow-up:** Verify navigation shortcuts and keyboard layout, local audio and autoplay, Openbox focus and disabled desktop bindings, Chromium policy and extension filtering on the VPS. See [ADR 0082](decisions/0082-shared-browser-navigation-and-hardening.md).

**Create from a link:** Verify `/create?video=...` through sign-in, successful creation and invalid or private URL rejection. Confirm the initial queue entry is present and playback remains idle. See [ADR 0080](decisions/0080-room-creation-from-link.md).

**Room queue suggestions:** Apply migration 0060 to the intended database before deploying the API. Verify member visibility, owner approval, concurrent queue changes and membership removal in the target environment. See [ADR 0079](decisions/0079-room-queue-suggestions.md).

**Playback permissions:** Apply migration 0061 to the intended database before starting the updated API. Verify owner changes, member controls, revocation and revision conflicts. See [ADR 0081](decisions/0081-room-playback-permissions.md).

**Room screenings:** Apply migration 0059 to the intended database before deploying the API. Verify room membership and owner permissions, concurrent cancellation and RSVP, reminder deduplication and delivery, Web calendar import, and v3 account export. See [ADR 0078](decisions/0078-room-screenings.md).

**Shared-browser deployment:** Restore authorized VPS SSH access, deploy the supervisor and staging gateway client, and release the Web SDK adapter. Run the signaling smoke procedure and verify controller input, TURN media, egress and extension filtering before general access.

## Room and mobile review

- Apply migration 0058 to the intended database before starting the updated API.
- Open two rooms in separate tabs. Change settings in one, switch rooms during a refresh, and confirm each room keeps its own settings. Check the People tab after closing and reopening a room tab.
- With LiveKit configured, start a host call from one account and join from another. Check auto-join, manual leave, camera/screen tiles and in-player picture-in-picture. Retry microphone permission after denying it.
- Pause and resume a YouTube video, seek using native controls, refresh as host and viewer, and check that the room position is preserved. Verify the status and unload controls stay clear of the video.
- On a phone, check the room stage selector, chat composer with the keyboard open, fullscreen with chat, safe-area spacing and navigation in portrait and landscape. Check 200% zoom and long room names.
- Check the compact chat shortcut from the People and Call tabs, narrow-screen volume adjustment, and call cleanup after room access is removed.
- In a disposable account, transfer one room and leave another owned. Clear the account and confirm the transferred room survives while the other room and its data are removed and its members lose access.

**Shared-browser next gate:** Stage the committed supervisor using the [recovery runbook](../deploy/shared-browser/VPS_RECOVERY.md), then verify worker startup, signaling, TURN media, egress, extensions and cleanup on the VPS. Keep general access disabled until the gates pass.

Manually review the public landing, private-route redirects and [guest invite flow](development/GUEST_INVITES.md) on desktop and phone. Check near-capacity joins, expired links and live YouTube, direct-video and HLS playback. Local API verification already covered account creation, guest-scoped access and revocation.

Review the revamped watch room and media controls on desktop and a phone-sized browser, followed by messages, discovery and account settings. Investigate reported YouTube and direct-link playback failures separately. Reference features awaiting product work are listed in the [Stitch ideas](STITCH_WEB_GAPS.md) and [WatchParty port gaps](WATCHPARTY_WEB_GAPS.md).

Shared browser source includes migration 0052 (applied only to the fresh local `watch` database), default-off NestJS lifecycle/grant routes, the Node gateway, and a separate mTLS supervisor with durable session state and a pinned Neko Docker worker adapter. Supervisor checks rootless Docker/`runsc`, exact per-session network membership and worker limits, seeds a mandatory Chromium proxy policy, generates TURN REST credentials, waits for Neko health, and retries cleanup. API, gateway, and supervisor typechecks pass; no tests or runtime checks ran. End-to-end deployment is still blocked by the missing gateway/egress/Coturn trusted-container bundle, DNS-pinning egress implementation, host firewall/destination blocks, and Linux/runtime verification. The gateway container bind mode is now configurable, but the listener must be published only on host loopback. Next, implement and review those trusted services and deployment wiring under [ADR 0074](decisions/0074-isolated-shared-browser.md) and [ADR 0075](decisions/0075-shared-browser-supervisor-egress.md). Keep `SHARED_BROWSER_ENABLED=false` until isolation, current membership, revocation, quota, cleanup, and WebRTC gates are verified.

Web/API room and direct-message attachments are implemented in source under [ADR 0072](decisions/0072-private-message-attachments.md): raw streamed uploads, up to five 4 MiB files per message, attachment-only sends, owner-only deletion while pending, ordered idempotency, private scoped storage, safe raster previews, forced downloads for other files, current-parent authorization, aggregate quota reservations, and cleanup reconciliation. Tauri source now uses session-backed Rust commands for upload/download/discard, shared reply-preview counts, focused React picker/list modules, and metadata-only IndexedDB outboxes. Desktop TypeScript no-emit checking and Vite production build pass; the local Tauri development window launches through Cargo, while packaging remains unverified. Migrations 0045–0051 are applied to the isolated verification database, and the fresh local `watch` database is migrated through 0052. Next, verify room/block and DM authorization, retries, quota races, upload/read/delete cleanup, 24-hour expiry, tombstone retention, browser accessibility, and persistent-volume behavior. The local `watch` database is disposable preview data; VPS staging has not been migrated. Android attachments remain open.

**Current local verification baseline:** On 2026-12-20, migrations 0000–0051 were applied to `watch_verify_20261213`; Drizzle consistency passed. The `watch` database was separately reset in-place inside the existing PostgreSQL Compose container and migrated through 0052 (53 journal entries). PostgreSQL and Redis Compose containers are healthy; API queue behavior remains unverified. The API build passed and both health endpoints return `ok` against the fresh local `watch` database. The repo `.env` may still point to `watch`; use the isolated database for migration checks when preserving preview data matters. Web navigation has a collapsible rail and mobile drawer with direction-aware RTL motion. A 320px view has no horizontal overflow; keyboard drawer controls and the desktop rail were checked. A programmatic 860px-to-862px resize closes the drawer and restores body scrolling, but leaves focus on the document body in this automation path; real-window focus retention, 200% zoom, RTL rendering, coarse-pointer sizing, and authenticated route behavior remain open. Verify virtualized room/DM history with long variable-height pages, older-page scroll anchoring, live updates, focused actions, keyboard access, and screen readers; verify unread-count and seek-value announcements with live data.

The home page now has direct room-creation and invitation-join actions, with health polling extracted from the route composer. A 320px browser check found no horizontal overflow; the mobile navigation opened by keyboard, Tab reached its links, and Escape closed it. `/rooms` reached its expected unavailable state with the API stopped, and `/join` showed its missing-token state without an invitation. Still verify 200% zoom, RTL, real-window focus retention during desktop resize, and authenticated room creation and invitation joining.

The independent Desktop client now opens on its Home dashboard, which previews rooms, API health, online friends, and recent history. Desktop TypeScript and production build pass; verify the layout, assistive-technology behavior, account-switch recovery, and native Tauri/WebView behavior when a runtime is available.

Official YouTube room playback now has Web/API/Tauri source under [ADR 0073](decisions/0073-youtube-embed-playback.md), with a shared player lifecycle and separate client transports. Configure a YouTube Data API key restricted to the YouTube Data API, then verify successful eligibility checks, Made for Kids and disabled-embedding blocks, unavailable-provider fallback, official controls/branding, autoplay recovery, seek/rate/repeat synchronization, the 200×200 minimum viewport, visibility gating, privacy-enhanced iframe behavior, and initial canonical history writes only after synchronization to the current room revision; verify paused starts at nonzero positions, fresh pause/end reads, and no pre-consent rows. Final source-exit checkpoints are best effort if the 15-second floor or an in-flight request applies. Tauri Rust formatting/offline compilation passed. Desktop dependencies are installed, but desktop TypeScript no-emit checking passes; packaged WebView origin/referrer behavior, including possible error 153, remains runtime-unverified. Android remains open. Before running multiple API instances, replace the process-local quota limiter with shared quota state or enforce a single API process.

Upload completion recovery now has focused worker and polling modules. Migrations 0045–0049 are applied to the isolated verification database; keep runtime verification gated on the isolated database and persistent media volume. Private HLS and thumbnail generation are implemented in source but await runtime verification.

Migration state in the historical roadmap entries below refers to the state on their recorded dates. On 2026-12-20 the local `watch` database was reset and migrated through 0052; `watch_verify_20261213` remains the isolated verification database through 0051. The source/dependency audit found no Stripe, Firebase, or paid-tier implementation in the checked Web/API/Desktop packages.

**Reference port status:** Explicit server-authorized Web and Tauri host streams are implemented in source under [ADR 0067](decisions/0067-host-streaming-local-room-files.md). Migration 0050 is applied to the isolated verification database; verify owner/member authorization, source/session transition races, token revocation and expiry, browser/WebView capture/audio behavior, bandwidth, and stream cleanup with LiveKit configured. Conversion remains a separate opt-in compatibility phase after these checks; do not add its control yet.

1. Keep web/API as the main feature path. Password recovery uses a one-time token, revokes active sessions, and queues configured Resend mail asynchronously in an AES-GCM encrypted outbox with retries. Generic email responses have a 250 ms minimum duration; runtime/statistical timing verification and actual email delivery remain open. Migration 0014 is applied to the isolated verification database. Web and Tauri account pages list active sign-in sessions and revoke one or all other sessions; verify same-account scope and current-session protection with PostgreSQL, then verify both clients when their runtimes are available. The Tauri sign-in flow can request a reset email in source; users complete the reset from the web reset page. The Tauri UI/native build and runtime remain unverified. Tauri Friends now searches exact eligible usernames through the authenticated API, locally filters loaded friends, manages incoming/outgoing requests and friend removal, and shows presence/status subject to privacy; desktop UI/native build and runtime remain unverified. Web/API now supports exact-handle lookup (ADR 0026); verify PostgreSQL relationship/privacy filtering and browser behavior. Runtime verification remains open. Private watch history is in web/API source: locally loaded media with metadata records progress for the signed-in account, with remove/clear controls and a 500-item cap; migration 0015 is applied to the isolated verification database. Direct messages now use content-free account/conversation SSE wake-ups, authorized cursor fetches, summary refreshes, and visible-page polling recovery across web and Tauri source (ADR 0039); multi-instance delivery and browser/PostgreSQL/Tauri runtime behavior remain unverified. Tauri search now has shared-contract pagination and refresh recovery in source; native verification remains open (ADR 0047). Blocking, web success toasts for Friends/block actions, custom statuses, friend requests, privacy-controlled presence, member-only room presence, room and direct-message typing indicators across web/API/Tauri source, synchronized browser playback, HLS `.m3u8` playback with account and per-stream quality/Data Saver controls, cinema fullscreen, capability-gated local-player Picture-in-Picture, focused owner-aware player keyboard shortcuts, personal watchlists, and shared room watchlists are in source. Owners can remove and ban current members in web and Tauri source; both clients expose ban listing, unban, and media-disconnect retry. Ordinary removal leaves reusable links active; a ban blocks both invitation join paths until an owner unbans (ADR 0042). Migration 0031 is applied to the isolated verification database, and database/browser behavior remains unverified. Optional TMDB discovery is implemented in Web/API and Desktop source, but the server-side token is not configured, so provider, Web/Tauri runtime and attribution behavior remain unverified; obtain a license before commercial use.
2. Continue splitting mixed-responsibility API, web and desktop files into focused domain modules. Room-password hashing, validation, attempt limiting, web/desktop prompts and transport use focused feature modules. The desktop personal watchlist lists/adds/removes, locally searches titles and hostnames without inspecting URL paths or queries, and copies URLs, and can explicitly open validated HTTP(S) sources in the system browser; it can now edit the shared Data Saver preference, desktop HLS.js quality and audio selection are in source; native build and WebView verification remain open. Do not depend on Next.js server code. Focused boundaries now include friend-request lifecycle and friendship list/removal, account settings, password recovery, room lifecycle, member management, reusable invitation creation/redemption, reusable-link listing/revocation, messages, owner-only room metadata, and email delivery services; the web account screen composes separate profile, presence, status and playback settings; desktop auth/room state and workspace shell; playback hooks and views; desktop block actions, messaging sidebar and shared message contracts/utilities; shared Rust validation and bounded SSE framing; desktop account-level message-event transport/listening, conversation-list client, history refresh and typing stream; desktop/web styles; web playback hooks, room/auth proxy request contracts and response shaping, with session-cookie validation/forwarding in its own module, room-chat contracts/view and transient typing state/presentation, direct-message typing state/presentation and shared response contracts, API playback SSE controller and web playback EventSource hook, Tauri room chat, bearer-invite, targeted-invitation, and room-activity modules, a shared room-activity TypeScript contract, desktop Friends shared-contract transport, list/polling and action modules plus invitation inbox state hooks, web Friends composer, separate list/action hooks, exact-search form/state hook, directory/request modules, blocked-account state/view, direct-message presentation, and password-recovery forms. The web room and direct-message outboxes separate IndexedDB persistence, account validation/retry state, pending-message presentation, and composer submission. API playback snapshots and queue CRUD now have separate controllers/services with shared access/query helpers; API room-message reads/cursor paging and writes/idempotency use separate services; room and direct-message typing events are transient, membership-checked, and filtered for blocks before SSE delivery; Tauri App session state and room-chat history reads/paging, message send/draft, history presentation, typing state, and the shared room-events stream live in focused modules behind thin UI composers. Review remaining near-threshold files for distinct responsibilities. Avoid package or crate downloads until they fit the user's small-download limit.
3. Migrations 0000–0051 have been applied to the isolated verification database; continue with the feature-specific database checks below. Verify media quota and active-upload concurrency, upload retry/resume identity, checksums, cancel/expiry cleanup, download ranges and account-deletion reconciliation on a persistent filesystem, in addition to room and direct-message reply target authorization, preview refresh, offline retry identity, and export fidelity, plus owner-only room pins, block filtering, pin limits and deletion cleanup; also verify account deletion's tombstone, same-account reauthentication, automatic owned-room handoff/deletion and host-stream/SSE/LiveKit cleanup, hard post-deletion/clear redirects, private-record cleanup, retained shared messages/pins/queue/playback, read-only deleted-peer DM history, concurrent room/user-write handling, and migrations 0032 and 0041; also verify author-only room-message edits/deletes, tombstone content constraints, reaction cleanup, idempotent retry conflicts, and mutation reconciliation under migration 0033; verify indexed room-message search authorization, GIN index usage, tombstone/block filtering and cursor pagination under migration 0034; verify direct-message search conversation/friendship/block authorization, GIN usage, query-bound cursors, and no read-position side effects under migration 0035; verify author-only edits/deletes, stable tombstones, search/unread exclusions, and bounded mutation reconciliation under migration 0036. Also verify Web Push subscription ownership and delivery with configured VAPID keys, then verify API readiness, email verification and password reset/session revocation, the Tauri reset-request response and web-page handoff, encrypted outbox retries and Resend delivery, timing distributions for known and unknown addresses, account/profile/friend/block/presence/Data Saver updates, web/Tauri account-session listing/revocation and friend-search privacy filtering, room permissions, owner-only room name/description editing, owner-only member removal and its presence/mention/targeted-invitation cleanup, room locking, configurable capacity changes and full-room invitation joins, room ownership transfer, optional room password changes and protected reusable/targeted invitation joins, reusable invitation listing/revocation, member-only room activity permissions/sequence paging/500-event retention, locked-invitation inbox state, invite/join denial while locked, and decline while locked, rejoin behavior through valid reusable links, invites, chat history/send and reaction authorization/block filtering and current-member-only counts, same-key message replay and changed-content conflict behavior, account-switch checks, direct-message authorization and unread-count/read-position accuracy, notification grouping/preferences/read state, room-mention recipient filtering and preferences, and mention cleanup on room open/leave, targeted invitation expiry/acceptance/decline/block cleanup, personal/room watchlist limits and permissions, and watch-history ownership, progress upserts, retention, single-item removal and clear-all against PostgreSQL. Verify playback revisions, URL-only queue updates, and SSE as well as migration 0028, web/Tauri local-file owner/viewer matching, media playback, drift correction, subtitle/object URL cleanup, and browser/Tauri behavior. The local fingerprint is sampled and must not be described as exact file identity.
4. Compile and verify the independent Windows Tauri client The desktop TypeScript no-emit check and Vite production build pass; continue UI/native/runtime verification. Playback and queue commands/response validators now live in separate Rust modules; verify them with the rest of the desktop client. `Cargo.lock` is present and `cargo build --locked --offline` passes; Windows packaging and Tauri runtime remain unverified. Verify reset-email requests (reset completion remains on the web page), owner room settings, member removal and room bans (list, unban, and disconnect retry), locking, capacity and ownership-transfer controls, reusable invite listing/revocation while locked and invite acceptance with the expanded room summary, favorite toggles, viewport-scoped desktop reaction reads/toggles and recovery, Tauri room-message edits/deletes and 50-ID reconciliation, and room-message search (source present; native verification pending), account deletion with current-password/typed confirmation and best-effort clearing of both local message outboxes, account export with its 12 MiB bound and WebView download behavior, focused-player Space/K/arrow/F keyboard shortcuts, friend exact-search/list/filter/request/removal and privacy-controlled presence/status, notifications, the command palette and its keyboard behavior, system tray show/hide/quit and close-to-tray behavior, user-triggered fullscreen cinema mode for locally loaded media, local personal-watchlist search filtering, desktop account profile/custom-status/presence/session flows, chat, direct-message, custom-status, shared Data Saver settings and playback parity after the API behavior is database-verified. Tauri camera capture, permission-free camera inventory and pre-capture device selection, account-default/room-local camera quality profiles, Automatic/Extreme Data Saver/Data Saver/Standard/High screen-share profiles with caps frozen at preview, private preview-before-publish, opt-in screen audio, and an off-by-default room-session camera auto-disable setting using only supported estimates (15 seconds of sustained very-poor quality; never restarts the camera; download estimate is only a rough upload proxy) are implemented in source with focused modules (ADR 0038, 0068–0071); verify account mapping, selected-device capture and unplug handling, supported/unsupported estimate behavior, shutoff timing and cancellation on recovery/operation/camera-off/opt-out/room change/unmount, no automatic restart, actual camera/display dimensions and frame rates when reported, requested camera dimensions, screen capture targets/bitrate/frame-rate caps, no mid-preview profile change, permission prompts, WebView2 screen picker, screen audio availability, local/remote tiles, stop/room-change cleanup and bandwidth on Windows. Strict targeted TypeScript checking of the shared contract and affected Desktop module graph using cached Web React/LiveKit types, and the full Web typecheck passed; verify behavior in Windows WebView2 with LiveKit configured. The account-level DM stream now has separate Rust and React modules; verify start/stop fencing, connected snapshot reconciliation, message-triggered summary/history refresh, hide/show reconnection, terminal revocation, 20/60-second polling recovery, account changes and API reconnects. Add Tauri matching-file selection and local playback after desktop dependencies are available.
5. Build Android (`apps/android`) as Native Kotlin + Jetpack Compose (ADR 0110) against the shared API contracts: auth/guest ladder, profile, rooms, synced Media3 playback + PiP, YouTube & VBrowser, LiveKit calls + screen share, chat, DMs, discovery, watchlists, library, notifications, and settings.
6. Continue through media library/processing, optional isolated browser support, voice/video expansion, notification expansion, operations, and release hardening only after the relevant permission and infrastructure boundaries are ready. Web room voice and member-authorized LiveKit tokens are now in source; the web panel also has autoplay recovery and microphone/speaker selection where supported, plus browser-only effective-type/downlink/RTT estimates. Web room and private-library players share HLS.js adaptive modes and conservative 240p/480p caps when browser estimates exist; High/fixed choices override them. Verify account Data Saver defaults, manual rendition choices, fallback and estimate behavior in Web and desktop runtimes. Camera quality now offers Automatic, Data saver, Standard, and High capture profiles; automatic mode uses a rough downstream estimate as an upload proxy, settles profile changes for four seconds, and lets manual choices override it (ADR 0032). Web and Tauri use the shared off-by-default, room-session camera shutoff policy: only a supported estimate sustained at a very-poor level for 15 seconds can turn off an already-active camera; it never turns it back on, and download estimates are only rough upload proxies (ADR 0038). Verify account Data Saver defaults and room-local overrides for camera/screen sharing, camera permission, profile changes, requested capture output, automatic camera-shutoff timing and recovery in browser and Windows WebView2 separately, permission-free device enumeration, explicit device switching/unplug recovery, and remote tiles; camera-off remains available for audio-only use (ADR 0032, ADR 0034). Web push-to-talk is in source: pointer press/release mutes on release, keyboard and assistive click activation toggles speaking, and cancel/focus/visibility cleanup stops talking (ADR 0033). Verify microphone error states, touch, keyboard/screen-reader activation, focus loss, and disconnect behavior in a browser; desktop and Android adapters remain open. Configure a LiveKit/TURN endpoint and verify microphone permission, audio, device switching, autoplay recovery, reconnection, expiry, membership, and participant removal/leave behavior before claiming runtime support. Web camera toggle and local/remote preview are in source; verify track cleanup. Screen-share quality offers Automatic, Extreme Data Saver, Data Saver, Standard, and High capture/encoding targets; verify browser output and the Safari fallback (ADR 0035). Preview-first screen sharing with opt-in screen/tab audio is in source; verify the browser picker, private preview, optional audio/video publication, remote tiles, stop behavior, and cleanup when capture ends or the room disconnects. Per-participant remote volume sliders are in source; verify volume changes for voice and screen-share audio in a browser. E2EE investigation remains open. Web history now reopens and resumes private library assets from saved progress without autoplay; the signed-in home page previews up to three recent items and refreshes on visibility/page show. PostgreSQL, browser seek behavior, and account-switch recovery remain unverified. Media library and metadata/HLS processing are implemented in source; migrations 0045–0049 are applied to the isolated verification database. Verify with isolated PostgreSQL, Redis, persistent media storage, and Docker before enabling processing. Private HLS renditions, thumbnails, estimated processing progress, and active HLS.js data-use estimates are implemented in source under ADR 0063–0066; verify processor recovery and ACK fencing, quota transfer, owner/room access revocation, segment serving, and Web playback before enabling processing. Private thumbnails are implemented in source; verify JPEG completeness, storage promotion, owner-only delivery, and browser refresh. Approximate FFmpeg timestamp progress is implemented in source under ADR 0065; verify its estimate and recovery behavior with the isolated runtime. Validate storage/processing costs before expanding. The in-app notification baseline covers friend requests, direct messages, room mentions, and recipient-targeted room invitations in web/API and Tauri source; verify it with PostgreSQL and compile the desktop client when dependencies are available. Web Push source requires VAPID configuration and the applied migration 0030; then verify browser delivery. Desktop build/runtime remain unverified; native OS alerts are future work.
7. Verify personal room favorites after PostgreSQL is available: confirm the applied migration 0024 behavior: each member's favorite state is private to their own summaries, and check favorite-first ordering and persistence in web and desktop clients. Keep future room-summary fields and validation in `packages/contracts/room-summary.ts`; native Rust validation should follow the same documented response contract.
8. With migrations 0025–0027 applied, verify reaction reads/writes, current-member-only counts, bidirectional block filtering, idempotent toggles, SSE wake-ups and polling recovery, plus concurrent room and direct-message replay, changed-content conflicts, and account-switch checks with multiple accounts. Verify the web and Tauri IndexedDB outboxes, idempotent retries, and account-switch behavior with migrations 0026–0027 applied; begin Android only after API/database behavior is stable.
9. Verify PWA installation and offline navigation on HTTPS or localhost, confirming that only the generic offline document and icon are served from cache. Verify browser PiP transitions and local drift correction against the latest known playback snapshot in the hidden tab; when desktop build prerequisites are available, verify WebView PiP capability gating, PiP transitions, and local drift correction against the latest known snapshot while the app is hidden. Verify the web command palette trigger, Ctrl/Cmd+K, keyboard selection, focus trapping/restoration, and screen-reader announcement in a browser. Room chat and desktop direct messages now use focused state hooks; Tauri room author-only edit/delete controls, authorized history reconciliation, and shared-contract room search are in source but await native verification. Verify search pagination, event/reconnect/visible-poll refresh, and account-switch clearing in the desktop runtime. Direct-message DTOs/TypeScript validation are shared in `packages/contracts/direct-messages.ts`. Room and direct-message web outboxes plus Tauri room/direct-message outboxes are implemented in source. Verify Tauri room queue persistence before composer clearing, 20-per-room/100-per-account limits, expected-account idempotent replay, online/visible retry backoff and stop after eight attempts, and explicit Retry/Remove behavior; Android outbox work remains. Continue the web/API roadmap and compile the desktop client when its dependencies are available within the download limit.
10. Verify local SRT/VTT cue display and subtitle controls with direct and HLS media, including browser and Tauri WebView accessibility and track cleanup. Desktop subtitle source is present but its build/runtime are unverified; implement Android subtitle presentation after its playback behavior is ready and can reuse the shared converter.
11. Verify web HLS audio-track choices with manifests advertising multiple languages: check labels, playlist updates, switching, and playback after source changes. Native-HLS choices are browser-managed; audio selection is local and does not enter room playback state.
12. Verify account data export against PostgreSQL and browser/Tauri sessions: confirm session-derived same-account scope, no-store behavior, the complete shared response contract, 413 behavior at each bound, and a stable export snapshot while source data changes. Compile the desktop client when dependencies are available, then verify its 12 MiB native response, shared DTO validation, 401/413 handling, and WebView download/save behavior. No migration is required.
13. Account deletion is implemented in web/API/Tauri source under [ADR 0044](decisions/0044-account-deletion.md). Migrations 0032 and 0041 are applied; verify shared-history retention and that physical deletes are restricted, private-record cleanup, room-transfer and concurrent-membership conflict codes/messages, concurrent room/user writes, and session invalidation. Verify the Tauri current-password/typed-confirmation flow and best-effort cleanup of both local message outboxes when desktop dependencies are available. Confirm browser local outbox cleanup; drafts on other devices remain local, and a failed Tauri local clear may leave drafts after restart although the server rejects deleted-account sends. Verify same-process/remote SSE expiry and LiveKit disconnection with a configured provider; email/push sends already in flight cannot be recalled.
14. Verify direct-message send/read status with two accounts: confirm `Sent` appears only after API persistence, the peer marker changes it to `Read` after a history read, deleted peers show no receipt, concurrent reads remain monotonic, and web/Tauri clients recover when process-local SSE is missed. `Sent` is not recipient-device delivery acknowledgment. No migration is required; PostgreSQL, browser, and native runtime behavior remain unverified (ADR 0049).
15. Configure a reachable LiveKit service before runtime verification. Build the Windows Tauri app when the icon and desktop dependencies are available; then verify the token command, room membership, microphone permission after explicit Join, mute/leave cleanup, remote audio/autoplay recovery, reconnect and owner removal with web and Tauri clients. The 2.26.1 desktop SDK is lockfile-pinned but was not downloaded (ADR 0050).
16. Migration 0037 is applied; verify room-message replies with two accounts: reject cross-room, deleted, and blocked targets; confirm previews update after edits, hide content after deletion or block changes, preserve reply IDs through offline retries and idempotent replay, and export authored reply relationships. Tauri reply UI/send and target-preserving outbox are now in source; desktop compilation and runtime behavior remain open (ADR 0051).
17. Migration 0038 is applied; verify direct-message replies with two friend accounts: reject cross-conversation, deleted, blocked, and inaccessible targets; confirm derived previews refresh after edits/deletion, deleted-peer history stays readable and read-only, reply IDs survive offline retries and idempotent replay, and exports retain authored reply references. Tauri reply UI/send and target-preserving outbox are now in source; desktop compilation and runtime behavior remain open (ADR 0052).
18. Migration 0039 is applied; verify room-message pins with an owner and multiple members: reject non-owner, cross-room, deleted, and block-hidden targets; verify the 50-pin cap, idempotent pin/unpin, room-first ownership-transfer races, block-filtered lists, live/reconnect refresh, message-delete cleanup, and shared pins after account deletion. Tauri pin listing and owner controls are now in source; verify the desktop UI and native transport when desktop dependencies are available (ADR 0053).
19. Migrations 0045–0049 are applied to the isolated verification database; verify Web media-library uploads on a persistent API volume: test 4 MiB and final short parts, mismatched chunk and assembled hashes, duplicate completion, account and aggregate quota races across accounts, subtitle/profile-photo additions and replacement, recovery after disconnect, cancellation and expiry cleanup, byte-range responses, traversal resistance, owner isolation, tombstoned-account cleanup, and reconciler recovery after interruption, plus owner-only MP4/WebM browser playback, seek/range behavior, browser codec support and session authorization. Configure a positive `MEDIA_STORAGE_LIMIT_BYTES` below the mounted volume size; account separately for assembly, staging, cleanup, and filesystem overhead because the logical aggregate cap does not measure disk usage. The current driver requires one API process with persistent disk. Default Vercel serverless storage and large function downloads are unsuitable. Migration 0043 is applied to the isolated verification database; verify Web room sharing with two members: owner-only add, membership checks on initial and byte-range requests, queue-item removal, asset/account deletion, owner transfer, forged reserved-path rejection, stale queue advancement, and same-origin range/header proxy behavior. Web/API sharing is in source; PostgreSQL and browser runtime remain open (ADR 0057). Migration 0044 is applied to the isolated verification database; verify subtitle count/byte quotas, concurrent upload/subtitle reservations, room membership and share revocation, VTT rendering, and asset/account cleanup. Saved sidecars are Web/API only; Tauri and Android playback remain open (ADR 0058). The metadata, HLS, private-thumbnail, and estimated-progress pipeline is in source under ADR 0062–0065: verify backfill, queue dispatch/recovery, active-attempt adoption and ACK fencing, cancellation/retry, owner-scoped polling, processor network/resource isolation, output-quota reservation/finalization, private manifests/segments, and metadata persistence with PostgreSQL/Redis and Docker. The PostgreSQL and Redis Compose containers now report healthy; API queue behavior remains unverified. FFprobe is absent on the host. Keep processing disabled until the isolated database and processor runtime are verified. Private HLS renditions, thumbnails, estimated processing progress, and active HLS.js data-use estimates are implemented in source under ADR 0063–0066; verify processor restart/ACK behavior, output quota transfer, owner/room access revocation, segment serving, and Web playback, including active-level bitrate estimate updates, before enabling media processing. Private thumbnails are implemented in source; verify JPEG completeness, storage promotion, owner-only delivery, migration 0049, and browser refresh. Approximate FFmpeg timestamp progress is implemented in source; verify the estimate and recovery behavior with the isolated runtime (ADR 0065).
20. When the desktop toolchain is available, compile and verify the Tauri media-library screen: confirm asset/session lists and delete/cancel requests stay in the authenticated Rust client, one account never sees another account's assets, sign-out/account switches clear loaded metadata, quota includes active reservations, visible/focus recovery refreshes active sessions, saved-part progress and cancellation update correctly, asset deletion removes the item from the view, and Rust holds at most one 4 MiB part buffer during file-drop upload. The file-drop/resume and explicit native Downloads source are implemented but need runtime verification, including size/hash integrity, collisions, account switches, Downloads permissions, large/slow transfers, and partial-file cleanup; authenticated native library playback remains open. Verify shared Web/Tauri UUIDv8 recovery after lost responses, cross-client exact-ID resume, account-switch rejection, API fingerprint enforcement before assembly, safe cancellation/expiry of pre-fingerprint sessions with different IDs, and separate same-name/same-size uploads with different content (ADR 0054).
21. Migration 0042 is applied; verify profile photos with two signed-in accounts: upload and replace normalized PNGs, reject invalid/oversized files, confirm only authenticated users can read and either-direction blocks return 404, and verify photo removal, account tombstone cleanup, transaction races, no-store behavior, and orphan recovery on the persistent API volume. Verify the Tauri settings flow and lazy avatar loads across account identity, friends/search/requests, conversation and blocked lists, direct-message header/messages/search results, room pins, room members/chat/search results, and live voice for account-switch clearing, photo/block-change refresh, visibility recovery, session expiration, and bounded authenticated Rust transport. Browser/Tauri image decoding and block-change behavior remain unverified; Android remains open (ADR 0056).

As each feature lands, keep route and screen files focused on one responsibility. Drizzle declarations now use focused identity, auth, social, notification, room, watchlist/history, and playback modules behind a compatibility barrel. Web and desktop playback screens are thin composers over server-state and local-device hooks; stylesheets are split into ordered feature files. API email transport has a dedicated service; registration/email verification and login/session handling use separate services, and password recovery remains focused. Desktop block mutations, its direct-message sidebar/contracts/outbox, shared Rust validation and API transport, and web room-chat contracts/view and room-reaction state/presentation are separate modules. Tauri room-history page IPC and shared response validation now live in the domain client; the history hook owns cursor orchestration, recovery, pagination and scroll reconciliation. Direct-message response validators now live in a dedicated Rust module shared by the conversation/message and search commands. Web direct messages separate request orchestration from conversation/thread rendering. The desktop root app keeps session/auth handling while its authenticated shell owns navigation and feature composition. Continue reviewing remaining screens and cohesive API services for mixed responsibilities. See [remaining work](REMAINING.md).

Keep implementation claims aligned with source and runtime evidence. Do not mark PostgreSQL-dependent behavior as working until the migrations have been applied and the flows have been verified.

**Direct-message mutation verification:** Migration 0036 is applied; verify author/current-friend authorization, account-deletion read-only behavior, tombstone/search/unread handling, live ID refresh and overflow recovery with two browser sessions. Desktop author-only mutation controls and bounded loaded-history reconciliation are in source; compile and verify the native client when its dependencies are available. Android remains behind the web/API and database-verification gate.
22. Verify the signed-in home history preview in a browser: confirm signed-out/empty/unavailable users see no private rows, at most the three latest items appear, same-origin library items resume from bounded progress only after a click, other sources open only in a safe new tab, and visibility/page-show recovery clears stale rows after an account change.
23. Verify the signed-in home online-friends preview with two accounts: confirm it shows only API-reported online friends allowed by the current privacy/block rules, hides on sign-out or when none are online, caps at four, and refreshes without showing stale data after tab/page return or an account switch.


## Free feature ports, 2026-12-28

Prepare the private cloud worker image and review the documented network, TURN, egress and certificate requirements before any provider provisioning.

Verify cloud worker provisioning and the gateway media path in an authorized environment before enabling cloud browser sessions. Verify peer sharing, HLS publishing, torrent playback and private object storage in an authorized runtime environment when development verification is requested.

Shared-browser duration, display preset and approved cloud profile selectors are now in the Web and desktop start panels. Apply migrations 0105 and 0106 before deploying the API. Coordinate the supervisor release and drain active sessions before rollback. Apply migration 0107 before setting room capacity above 50 and coordinate client releases.

For multiple API instances, configure the same private `HLS_RELAY_REDIS_URL` on each. See [shared HLS relay storage](decisions/0289-shared-hls-relay-storage.md) for limits and failure behavior.
