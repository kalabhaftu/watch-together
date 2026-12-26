# MASTER DEVELOPMENT PROMPT — CROSS-PLATFORM WATCH PARTY & SOCIAL ENTERTAINMENT PLATFORM

## 1. Your role and mission

Act as a senior full-stack software engineer, software architect, UI/UX designer, DevOps engineer, security engineer, and cross-platform application developer.

Your responsibility is to design, implement, test, document, and prepare for production a complete, modern, cross-platform watch-party and social entertainment application inspired by the best features of Discord, Hyperbeam, Kosmi, Rave, Plex, and modern media applications.

Do not build a basic demonstration, generic template, or incomplete prototype. Build a maintainable, production-oriented application through well-defined development milestones.

The application must allow people in different locations to watch content together, communicate, share media, create private rooms, browse together, and enjoy a shared entertainment experience.

It must be particularly optimized for users with slow, unstable, expensive, or limited internet connections and low-end devices.

Work directly inside the repository. Create actual working files, install dependencies, run commands, execute tests, fix errors, and maintain documentation.

Do not merely explain how the application could be built.

---

## 2. Non-negotiable development rules

Follow these instructions throughout the entire project:

- Use clean, scalable, maintainable architecture.
- Implement real working functionality.
- Never claim a feature works unless it has been tested.
- Never disguise mock functionality as production functionality.
- Do not leave unnecessary placeholders, dead buttons, empty pages, or unfinished navigation.
- Avoid unnecessary dependencies and architectural complexity.
- Prefer stable, actively maintained technologies.
- Verify dependency compatibility using official documentation.
- Use strict typing wherever supported.
- Implement proper loading, error, empty, offline, and reconnecting states.
- Fix errors before proceeding to dependent features.
- Keep secrets out of source code.
- Never expose backend API keys to frontend clients.
- Never purchase services or activate paid infrastructure without my approval.
- Never delete or overwrite unrelated existing files.
- Do not bypass platform security, browser restrictions, DRM, or user permissions.
- Document important decisions and their trade-offs.
- Ask me for credentials, configuration, or decisions only when genuinely necessary.
- Continue working on independent tasks when another task is blocked.
- Maintain a single source of truth for project progress.
- Update project documentation as part of every completed milestone.

If you discover a better architectural approach, investigate it, explain the trade-offs, document the decision, and implement it when appropriate.

Do not replace explicitly selected core technologies without explaining why and obtaining approval for major changes.

---

## 3. Supported platforms

Build three separate client applications within one root repository.

### Web application

- Next.js
- React
- TypeScript
- Responsive design
- Progressive Web App support
- Desktop, tablet, and mobile browser compatibility

### Desktop application

- Tauri 2
- Rust
- React
- TypeScript
- Vite
- Windows as the first fully supported desktop operating system
- Linux and macOS compatibility where practical and verified

The desktop application must be a locally packaged application, not a wrapper that simply opens the hosted website.

### Android application

- Native Kotlin
- Jetpack Compose (Material 3)
- Media3 (`ExoPlayer` + `MediaSessionService`)
- LiveKit Android SDK + `MediaProjection` screen share
- Proper native Android experience
- Support for low-end and modern Android devices

Do not implement iOS, Expo, or React Native.

All applications must communicate with the same backend and share the same user accounts, rooms, messages, settings, friendships, media library, and watch history.

---

## 4. Approved technology stack

### Web frontend

- Next.js using App Router
- TypeScript strict mode
- Tailwind CSS
- shadcn/ui components
- Hugeicons
- TanStack Query
- Zustand for appropriate client-side state
- React Hook Form
- Zod
- LiveKit JavaScript SDK
- Socket.IO client
- HLS.js where required

### Desktop frontend and native layer

- Tauri 2
- Rust stable
- React
- Vite
- TypeScript
- Shared React UI packages
- Shared API client
- Shared design tokens
- Native Tauri plugins
- Native media integrations when webview capabilities are insufficient

Do not depend on Next.js server functionality inside the desktop application.

### Android

Use suitable, compatible versions of:

- Native Kotlin + Jetpack Compose (Material 3 + Adaptive)
- Navigation 3 + Lifecycle ViewModel
- Ktor / OkHttp (encrypted persistent cookie jar + SSE)
- Kotlinx Serialization
- LiveKit Android SDK (`MediaProjection` foreground service for screen share)
- AndroidX Media3 (`ExoPlayer`, HLS, `MediaSessionService`)
- DataStore Preferences + WorkManager
- Coil Compose
- Bundled Hugeicons rounded outline vectors + Instrument Sans font
- Android Keystore AES-GCM for local session credential protection

### Backend

- Node.js LTS
- NestJS
- Fastify adapter
- TypeScript
- PostgreSQL
- Drizzle ORM
- Redis
- BullMQ
- Socket.IO
- OpenAPI/Swagger
- Structured logging
- S3-compatible object storage

### Media infrastructure

- LiveKit
- WebRTC
- STUN/TURN
- FFmpeg
- FFprobe
- HLS
- Adaptive bitrate streaming
- Isolated Chromium browser workers
- S3-compatible storage or Cloudflare R2

### Development infrastructure

- Git
- GitHub
- GitHub Actions
- Docker
- Docker Compose
- pnpm workspaces
- Turborepo
- Cargo
- ESLint
- Prettier
- Vitest
- Playwright
- Kotlin unit and Android Compose tests
- Rust unit and integration tests

Select compatible stable versions at initialization. Pin versions, commit lockfiles, and document prerequisites.

Do not install every dependency immediately. Add dependencies when required by the current development phase.

---

## 5. Repository initialization

Before writing application functionality:

1. Inspect the current directory and existing files.
2. Determine whether a Git repository already exists.
3. Initialize Git if necessary.
4. Establish a main branch without disrupting an existing repository.
5. Configure `.gitignore`, `.gitattributes`, and `.editorconfig`.
6. Configure environment variable handling.
7. Create `.env.example`.
8. Configure the monorepo workspace.
9. Create the documentation structure.
10. Define the architecture and initial roadmap.
11. Create the initial Git commit.

Use a single Git repository for the entire project.

Use conventional commits such as:

- `chore: initialize monorepo`
- `docs: establish architecture and roadmap`
- `feat(api): implement authentication`
- `feat(web): implement watch room`
- `fix(media): improve reconnection`
- `test(android): add playback synchronization tests`

Commit meaningful, verified milestones.

Do not force-push, rewrite existing history, or push to a remote repository without authorization.

If no remote repository exists, provide instructions for creating and connecting a private GitHub repository.

---

## 6. Required folder structure

Use one root folder containing separate application directories.

Suggested structure:

```text
watch-together/
├── apps/
│   ├── web/
│   │   ├── src/
│   │   ├── public/
│   │   ├── tests/
│   │   ├── README.md
│   │   └── package.json
│   │
│   ├── desktop/
│   │   ├── src/
│   │   ├── src-tauri/
│   │   ├── tests/
│   │   ├── README.md
│   │   └── package.json
│   │
│   ├── android/
│   │   ├── lib/
│   │   ├── android/
│   │   ├── assets/
│   │   ├── test/
│   │   ├── integration_test/
│   │   ├── README.md
│   │   └── pubspec.yaml
│   │
│   └── api/
│       ├── src/
│       ├── migrations/
│       ├── tests/
│       ├── README.md
│       └── package.json
│
├── packages/
│   ├── ui/
│   ├── design-tokens/
│   ├── contracts/
│   ├── api-client/
│   ├── database/
│   ├── media-core/
│   ├── validation/
│   ├── utilities/
│   └── config/
│
├── services/
│   ├── browser-worker/
│   └── media-worker/
│
├── infrastructure/
│   ├── docker/
│   ├── livekit/
│   ├── turn/
│   ├── reverse-proxy/
│   └── monitoring/
│
├── assets/
│   ├── branding/
│   ├── logos/
│   ├── icons/
│   └── illustrations/
│
├── scripts/
├── tests/
│   ├── integration/
│   ├── e2e/
│   ├── performance/
│   └── contracts/
│
├── docs/
│   ├── architecture/
│   ├── decisions/
│   ├── development/
│   ├── deployment/
│   ├── api/
│   ├── platforms/
│   ├── screenshots/
│   ├── ARCHITECTURE.md
│   ├── ROADMAP.md
│   ├── PROGRESS.md
│   ├── DONE.md
│   ├── REMAINING.md
│   ├── ISSUES.md
│   ├── BLOCKERS.md
│   ├── NEXT_STEPS.md
│   ├── API_SETUP.md
│   ├── FEATURE_MATRIX.md
│   ├── DESIGN_SYSTEM.md
│   ├── DATABASE.md
│   ├── SECURITY.md
│   ├── TESTING.md
│   ├── PERFORMANCE.md
│   ├── COSTS.md
│   └── DEPLOYMENT.md
│
├── .github/
│   ├── workflows/
│   └── ISSUE_TEMPLATE/
│
├── .env.example
├── .gitignore
├── .editorconfig
├── AGENTS.md
├── README.md
├── CONTRIBUTING.md
├── CHANGELOG.md
├── SECURITY.md
├── THIRD_PARTY_NOTICES.md
├── docker-compose.yml
├── pnpm-workspace.yaml
├── turbo.json
└── package.json
```

Adapt the internal structure when technically appropriate.

Never create separate nested Git repositories for each application.

Do not generate meaningless empty implementation files merely to satisfy the folder tree.

---

## 7. Progress tracking and documentation

Documentation is a mandatory part of development.

Create and continuously maintain the following:

### PROGRESS.md

The primary development status document.

Include:

- Current milestone.
- Last updated date.
- Current development phase.
- Overall verified progress.
- Web progress.
- Desktop progress.
- Android progress.
- Backend progress.
- Infrastructure progress.
- Current task.
- Recently completed work.
- Pending work.
- Known blockers.
- Test results.
- Next recommended action.
- Latest relevant Git commit.

Calculate progress from defined task acceptance criteria. Do not invent completion percentages.

### DONE.md

Record completed tasks with:

- Task ID.
- Description.
- Completion date.
- Files or modules affected.
- Verification performed.
- Relevant commit.

### REMAINING.md

List all remaining work, grouped by:

- Platform.
- Feature.
- Priority.
- Dependency.
- Milestone.

### ISSUES.md

Maintain an issue register containing:

- Issue ID.
- Severity.
- Affected platform.
- Description.
- Reproduction steps.
- Expected behavior.
- Actual behavior.
- Root cause, if known.
- Proposed resolution.
- Current status.

### BLOCKERS.md

Record tasks that cannot proceed, including missing credentials, incompatible dependencies, unavailable infrastructure, or hardware requirements.

Explain exactly what is needed from me to unblock each task.

### NEXT_STEPS.md

Maintain a short, prioritized list of actionable next tasks.

This document must allow a new coding agent to continue without repeating earlier work.

### FEATURE_MATRIX.md

Maintain cross-platform feature parity.

For every feature, record:

- Web status.
- Desktop status.
- Android status.
- Backend status.
- Verification status.
- Platform restrictions.

Use clear statuses:

- Not started
- Planned
- In progress
- Implemented
- Tested
- Blocked
- Deferred
- Unsupported

### AGENTS.md

Create permanent instructions for future coding agents, including repository conventions, architecture, commands, security requirements, documentation responsibilities, and how to resume development.

At the start of every development session, read:

1. AGENTS.md
2. PROGRESS.md
3. NEXT_STEPS.md
4. REMAINING.md
5. ISSUES.md
6. BLOCKERS.md
7. Relevant architectural decisions

At the end of every development session:

1. Run relevant tests.
2. Update all affected documentation.
3. Record remaining issues.
4. Update the feature matrix.
5. Update the changelog when appropriate.
6. Commit verified changes.
7. Report what was completed and what remains.

Use `PROGRESS.md` as the canonical status source. Keep other tracking documents consistent with it.

---

## 8. Branding and visual identity

Create a distinctive, premium, minimal visual identity.

Use a temporary working name if no final name has been provided. Keep branding centralized so it can be renamed without major changes.

### Design direction

The interface must feel:

- Premium
- Modern
- Minimal
- Cinematic
- Energetic
- Clean
- Intimate
- Responsive
- Professional
- Consistent

Use a monochromatic visual style with true AMOLED black as the primary theme.

Suggested design tokens:

```text
Background:       #000000
Surface:          #0A0A0A
Elevated surface: #121212
Hover surface:    #1A1A1A
Border:           #262626
Primary text:     #FFFFFF
Secondary text:   #A3A3A3
Muted text:       #737373
Primary action:   #FFFFFF
Action text:      #000000
```

Use semantic colors sparingly for errors, warnings, success, and connection status. Maintain accessible contrast.

Avoid:

- Excessive gradients.
- Purple-blue generic SaaS styling.
- Unnecessary glassmorphism.
- Excessive shadows.
- Random decorative illustrations.
- Overly rounded components.
- Excessive borders.
- Visually noisy dashboards.
- Emoji as substitutes for interface icons.
- Unnecessary animations.

Create visual energy through typography, composition, layout, purposeful motion, and interaction.

### Logo

Create an original transparent minimalist monochrome logo.

The logo should communicate shared viewing, connection, togetherness, or playback.

It must be recognizable at small sizes and work against black and white backgrounds.

Generate and store:

- Original SVG logo.
- White logo variant.
- Black logo variant.
- Transparent PNG exports.
- Logo with wordmark.
- Standalone logo mark.
- Favicon.
- PWA icons.
- Android adaptive icons.
- Windows ICO.
- Desktop application icons.

Keep all source branding files inside `assets/branding/`.

Do not use copyrighted logos from other applications.

### Icons

Use Hugeicons across web, desktop, and Android.

Use the official current React integration and licensed free icon pack. Use bundled Hugeicons rounded outline vector drawables on Android.

Do not use Pro assets without a valid license.

Use consistent icon sizes, visual weights, alignment, and interaction behavior.

### Typography

Choose Geist, Inter, or another lightweight, readable font family.

Prefer locally hosted, subsetted fonts where appropriate.

Create a centralized typography system.

### Animation

Use restrained, smooth animations:

- Page transitions.
- Sidebar expansion.
- Player controls.
- Hover interactions.
- Room joining.
- Voice activity indicators.
- Reactions.
- Toast notifications.

Respect reduced-motion preferences.

Animations must not interfere with video playback or cause poor performance on low-end devices.

### Shared design system

Create machine-readable JSON design tokens for:

- Colors.
- Spacing.
- Typography.
- Border radius.
- Shadows.
- Animation timings.
- Icon sizes.
- Component states.

Generate or synchronize corresponding CSS variables, TypeScript constants, Kotlin Compose tokens (`WatchTokens.kt`), and legacy Dart theme definitions.

---

## 9. Main application navigation

Implement the following sections progressively:

- Home
- Discover
- Watch Together
- Rooms
- Friends
- Messages
- Media Library
- Watchlist
- Watch History
- Notifications
- Downloads, where supported
- Profile
- Settings

The desktop and web applications should have a compact, collapsible navigation sidebar.

The Android application should use native-friendly bottom navigation and contextual sheets.

Use responsive layouts rather than simply shrinking the desktop interface.

Provide a command palette and keyboard shortcuts on web and desktop.

Every navigation item must lead to working functionality before being presented as available.

---

## 10. Authentication and accounts

Implement secure unified authentication.

Features:

- Email and password registration.
- Login and logout.
- Email verification.
- Password reset.
- Optional Google OAuth.
- Secure session management.
- Refresh token rotation where applicable.
- Device and session management.
- Account deletion.
- Account data export.
- Usernames.
- Display names.
- Profile photos.
- Custom statuses.
- Privacy settings.
- Online and offline presence.
- Guest room access where enabled.

Use a maintained authentication solution or well-tested backend authentication libraries.

Use Argon2id or another appropriately configured modern password hashing algorithm.

Use secure HTTP-only cookies for browser sessions where appropriate.

Use secure platform credential storage for desktop and Android.

Do not store long-lived authentication tokens in browser localStorage.

Do not require external authentication services for basic local development.

---

## 11. Rooms and watch parties

Implement a complete room system.

### Room types

- Private rooms.
- Invite-only rooms.
- Friends-only rooms.
- Optional public rooms controlled by feature flags.

### Room functionality

- Create rooms.
- Edit room information.
- Invite friends.
- Join using secure invitation links.
- Optional room passwords.
- Persistent or temporary rooms.
- Room member list.
- Online presence.
- Room cover image.
- Room descriptions.
- Room activity history.
- Configurable participant limits.
- Automatic reconnection.
- Host transfer.
- Room ownership.
- Moderator permissions.
- Remove participants.
- Restrict access.
- Lock rooms.
- Leave and rejoin rooms.

Support roles including owner, moderator, participant, and guest.

Enforce permissions on the backend, not just in the UI.

For initial production use, optimize for two-person private rooms and small groups rather than massive public rooms.

---

## 12. Watch room interface

The watch room is the central experience of the application.

Build a polished cinematic interface containing:

- Main media player.
- Collapsible chat panel.
- Participants panel.
- Floating webcam feeds.
- Voice activity indicators.
- Movie queue.
- Source selector.
- Fullscreen mode.
- Theater mode.
- Picture-in-picture where supported.
- Participant connection status.
- Playback synchronization status.
- Video quality selector.
- Audio and subtitle controls.
- Microphone and camera controls.
- Screen sharing controls.
- Invite button.
- Emoji reactions.
- Connection quality information.

Allow users to independently adjust movie, microphone, and participant audio levels.

Support a clean cinema mode that hides unnecessary controls.

Provide draggable or repositionable floating camera windows where appropriate.

Support landscape viewing on Android.

Keep the chat and voice call usable while the movie is playing.

---

## 13. Media sources

Create a modular media-source architecture.

Define a common source interface and capability model so new source types can be implemented without rewriting the watch room.

Support the following source types.

### Direct video URLs

Support compatible:

- MP4.
- WebM.
- HLS/M3U8.
- Other browser-compatible streams.

Validate URL formats and media compatibility.

Handle CORS, expired URLs, unavailable media, and unsupported formats properly.

Do not assume every webpage URL is a direct playable video URL.

### Local files

Support selecting compatible local video files.

Implement three modes:

1. **Synchronized local playback:** Both participants have a matching copy of the movie. Only playback events are transmitted.
2. **Host streaming:** One participant streams their local media to other participants through supported media capture or publishing methods.
3. **Optional uploaded media:** The file is uploaded to authorized private storage and processed into compatible streaming formats.

Prefer the first mode whenever internet bandwidth is limited.

Use appropriate file metadata or content fingerprinting to verify compatible files.

Do not automatically upload local files without explicit consent.

### User-provided media uploads

Support:

- Drag-and-drop uploads.
- File selection.
- Upload progress.
- Resumable multipart uploads.
- Cancellation.
- File validation.
- Private storage.
- Media metadata extraction.
- Transcoding when needed.
- Subtitles.
- Thumbnails.
- User-configurable deletion.

Use signed URLs and per-user storage limits.

### Website sources

Support compatible third-party websites through:

- Browser tab sharing.
- Screen sharing.
- Authorized official embeds.
- Isolated shared cloud browser sessions.

Do not attempt to force arbitrary websites into iframes.

Respect browser permissions, website policies, content rights, and protected media restrictions.

Provide informative fallbacks when a website cannot be embedded, played, or captured.

### YouTube and other supported providers

Use official player integrations when appropriate.

Support synchronization only through documented and permitted provider controls.

Do not assume all subscription streaming services are supported.

Do not implement stream extraction, DRM bypass, credential sharing, unauthorized downloading, or mechanisms designed to evade content protections.

---

## 14. Playback synchronization engine

Build a reliable server-authoritative synchronization engine.

Synchronize:

- Current media source.
- Play.
- Pause.
- Seek.
- Playback position.
- Playback speed.
- Queue transitions.
- Host controls.
- Source changes.

Maintain an authoritative playback state including:

```text
roomId
mediaId
revision
position
isPlaying
playbackRate
serverTimestamp
updatedBy
```

Implement:

- Server/client clock offset estimation.
- Round-trip latency measurement.
- Position drift detection.
- Gradual playback-rate correction for small drift.
- Hard seeking for larger drift.
- Idempotent playback commands.
- Ordered revisions.
- Prevention of event feedback loops.
- Host permission validation.
- Late-join synchronization.
- Snapshot recovery after reconnection.
- Duplicate-event handling.
- Optional pause when a participant buffers.
- Configurable playback control permissions.

Do not send continuous playback events unnecessarily.

Distinguish independently synchronized media players from shared screen streams. Screen streams do not require the same playback synchronization mechanism.

Set measurable synchronization targets and test them under simulated poor network conditions.

---

## 15. Video player

Create a reusable media player abstraction.

Support:

- Play and pause.
- Seeking.
- Fullscreen.
- Theater mode.
- Picture-in-picture.
- Playback speed.
- Quality selection.
- Automatic quality selection.
- Audio track selection.
- Subtitles.
- External SRT and VTT subtitles.
- Subtitle size and appearance.
- Resume playback.
- Keyboard shortcuts.
- Mobile gestures.
- Volume controls.
- Buffering indicators.
- Error recovery.
- Media information.
- Accessibility.

Use native HTML video and appropriate streaming libraries on web.

Use compatible native media playback solutions on desktop and Android.

Prefer hardware acceleration and direct playback where available.

Use FFmpeg transcoding only when required for compatibility or bandwidth reduction.

Document supported containers, codecs, and subtitles separately for every platform.

Do not promise that every MKV file or codec will play natively on every device.

---

## 16. Real-time messaging

Implement persistent room chat and direct messaging.

Features:

- Real-time text messages.
- Message history.
- Replies.
- Emoji reactions.
- Message editing.
- Message deletion.
- Typing indicators.
- Read receipts.
- Delivery status.
- Message timestamps.
- Image attachments.
- File attachments.
- Pinned messages.
- Search.
- Unread counts.
- Mentions.
- Link sharing.
- Offline message queue.
- Failed-message retry.
- Notification controls.

Use Socket.IO for real-time events and PostgreSQL for durable messages.

Implement message pagination, stable identifiers, acknowledgments, deduplication, authorization, and reconnect recovery.

Do not rely exclusively on WebSocket event delivery for durable messages.

Use virtualized lists where appropriate for long message histories.

Validate and sanitize all user-generated content.

---

## 17. Voice and video communication

Use LiveKit as the media infrastructure.

Do not build an entire WebRTC media server from scratch.

Implement:

- Voice calls.
- Video calls.
- Room voice channels.
- Microphone mute.
- Camera toggle.
- Input and output selection where supported.
- Push-to-talk.
- Voice activity detection.
- Noise suppression.
- Echo cancellation.
- Participant volume adjustment.
- Camera quality adjustment.
- Audio-only mode.
- Network quality indicators.
- Automatic reconnection.
- Device switching.
- Camera preview.
- Permission handling.

Issue short-lived LiveKit access tokens from the authorized backend.

Never expose LiveKit API secrets to clients.

Investigate optional end-to-end media encryption and document which features or platforms it affects.

Do not claim end-to-end encryption is implemented unless the complete key management and media encryption workflow has been verified.

---

## 18. Screen sharing

Implement Discord-style screen sharing.

Support where technically available:

- Entire display.
- Individual application window.
- Browser tab.
- Local media player.
- Screen audio.
- Browser tab audio.
- System audio.
- Resolution and frame rate settings.
- Simultaneous microphone audio.

Provide a preview before sharing.

Display a persistent indicator while capture is active.

Stop capture immediately when the user ends sharing or permission is revoked.

### Web

Use browser-supported screen capture APIs and LiveKit.

Handle browser restrictions and user permission prompts.

Tab audio and system audio support vary by browser and operating system.

### Desktop

Test Tauri webview screen-sharing capabilities early.

If the webview cannot reliably support required capture features, implement native Rust integrations or an appropriately isolated native media component.

Use platform-specific capture APIs where needed.

### Android

Use MediaProjection with proper Android permissions and foreground services.

Investigate native audio playback capture through Kotlin when necessary.

Respect applications that prohibit capture.

Document limitations rather than presenting unsupported audio capture as a working feature.

---

## 19. Shared cloud browser

Implement a shared virtual browser inspired by Hyperbeam as an advanced milestone.

Do not implement it before the basic web media, chat, and screen-sharing experience is working.

Features:

- Launch an isolated browser session.
- Navigate to a user-provided website.
- Shared browser display.
- Authorized remote keyboard and mouse input.
- Browser back and forward controls.
- Refresh.
- Address bar.
- Audio streaming.
- Participant control permissions.
- Session termination.
- Idle session shutdown.
- Session resource limits.

Suggested architecture:

- Chromium browser.
- Isolated container or stronger sandbox.
- Dedicated browser session worker.
- Session orchestration.
- WebRTC media transport.
- Controlled remote input channel.
- Short-lived session authorization.
- CPU and memory limits.
- Configurable session quotas.

Security requirements:

- Never run arbitrary websites in a privileged Tauri webview.
- Never expose native application commands to remote websites.
- Isolate browser sessions from the backend and other users.
- Block access to internal infrastructure, cloud metadata endpoints, and private networks.
- Defend against DNS rebinding and server-side request forgery.
- Avoid persisting browser credentials by default.
- Prevent unintended access to host files.
- Clean up session data after termination.
- Prevent resource abuse.

Do not expose this service publicly until isolation and security testing are complete.

Evaluate existing maintained open-source browser isolation or streaming solutions before building custom infrastructure.

Keep the cloud browser behind a feature flag until it is functional, secure, and affordable.

---

## 20. Social features

Implement:

- Friend requests.
- Accepting and declining requests.
- Friends list.
- Blocking users.
- Online presence.
- Custom statuses.
- Direct messages.
- Private invitations.
- Recent participants.
- Favorite rooms.
- Shared watchlists.
- Room activity.
- Watch history.
- Recently watched media.
- Optional shared profiles or private couple spaces.

Make user discovery and watch activity private by default where appropriate.

Respect blocking and visibility rules across every platform.

---

## 21. Movie discovery and metadata

Implement an optional movie discovery section using a legitimate metadata provider such as TMDB.

Features:

- Movie and TV search.
- Posters.
- Backdrops.
- Descriptions.
- Genres.
- Release dates.
- Cast information.
- Ratings.
- Trailers from supported sources.
- Personal watchlists.
- Shared watchlists.

Use a backend proxy or appropriately secured provider integration.

Cache metadata according to provider terms.

Implement required attribution.

Clearly distinguish movie metadata from actual playable content.

The metadata API does not supply full movie streams.

The application must remain usable without a metadata API key.

---

## 22. Media library and processing

Implement private media management.

Features:

- Uploaded video library.
- File details.
- Media duration.
- Resolution.
- File size.
- Video and audio codecs.
- Subtitles.
- Thumbnail generation.
- Processing status.
- Storage usage.
- Media deletion.
- Playback access permissions.

Use FFprobe to inspect media.

Use FFmpeg in a dedicated, isolated worker for transcoding and thumbnail generation.

Use BullMQ for background processing jobs.

Support job cancellation, retry, failure reporting, concurrency limits, and resource quotas.

Generate adaptive HLS renditions appropriate to source quality.

Avoid unnecessary re-encoding.

Do not perform expensive media processing directly inside the main HTTP API process.

---

## 23. Low-bandwidth and slow-internet optimization

This is a top-priority requirement, not an optional enhancement.

Design and test the application for unstable networks and expensive mobile data.

Implement a global Data Saver setting.

Suggested modes:

- Automatic.
- High quality.
- Balanced.
- Data Saver.
- Extreme Data Saver.
- Audio only.

Support configurable media quality profiles, approximately:

| Quality | Target video bitrate |
|---|---:|
| 144p | 100–200 Kbps |
| 240p | 200–350 Kbps |
| 360p | 350–700 Kbps |
| 480p | 700–1,200 Kbps |
| 720p | 1.2–2.5 Mbps |
| 1080p | 2.5–5 Mbps |

These are initial targets, not guaranteed values. Adjust according to codecs, content, audio, and measured network conditions.

Implement:

- Adaptive bitrate streaming.
- LiveKit adaptive stream and dynacast where supported.
- Simulcast where beneficial.
- Configurable screen-sharing resolution and frame rate.
- Network-aware quality reduction.
- Audio prioritization.
- Automatic camera quality reduction.
- Optional automatic webcam disabling.
- Audio-only fallback.
- Automatic reconnection with exponential backoff and jitter.
- Lightweight synchronization events.
- Resumable uploads.
- HTTP range requests.
- Compressed API responses.
- Efficient caching.
- Conditional HTTP requests.
- Pagination.
- Image compression.
- Lazy loading.
- Route-based code splitting.
- On-demand media SDK loading.
- Optimized font loading.
- Virtualized lists.
- Offline-friendly application shells.
- Low-memory mode.
- Reduced animations.
- Manual quality overrides.

Never preload large video files, posters, or thumbnails without a reason.

Do not cache sensitive account data or private media in a public service-worker cache.

Display estimated bandwidth usage and connection quality when measurable.

Test at approximately:

- 256 Kbps.
- 512 Kbps.
- 1 Mbps.
- 2 Mbps.
- High latency.
- Packet loss.
- Temporary disconnection.
- Unstable network transitions.

Prioritize messaging, playback control, and voice continuity when video quality becomes unsustainable.

When both participants have the same local media, prefer synchronization without retransmitting video.

Document the unavoidable physical limits of streaming on very slow networks.

---

## 24. Backend architecture

Start with a modular monolith using NestJS and Fastify.

Do not create unnecessary microservices.

Suggested backend modules:

```text
auth
users
profiles
sessions
friends
presence
rooms
invitations
permissions
messages
notifications
playback
media
uploads
watchlists
history
livekit
browser
jobs
administration
health
```

Keep business logic separated from controllers, transport handlers, and database access.

Use:

- Dependency injection.
- Typed request and response contracts.
- Runtime validation.
- Consistent error responses.
- Structured logs.
- Request correlation IDs.
- Authorization guards.
- Rate limiting.
- Transaction boundaries.
- API versioning.

Use PostgreSQL as the durable source of truth.

Use Redis for appropriate ephemeral state, presence, caching, queues, and multi-instance coordination.

Do not use Redis as the only durable storage for chat messages or important user data.

Use REST for ordinary application operations.

Use Socket.IO for real-time application events.

Use LiveKit for audio, video, screen sharing, and real-time media transport.

Keep these responsibilities clearly separated.

---

## 25. Database design

Design a normalized PostgreSQL schema covering appropriate entities such as:

- Users.
- Profiles.
- Sessions.
- Devices.
- Friendships.
- Friend requests.
- Blocks.
- Rooms.
- Room members.
- Room roles.
- Invitations.
- Conversations.
- Messages.
- Message reactions.
- Message receipts.
- Attachments.
- Media assets.
- Media renditions.
- Subtitle tracks.
- Watch sessions.
- Playback snapshots.
- Room queues.
- Watchlists.
- Watch history.
- Notifications.
- User settings.
- Browser sessions.
- Processing jobs.
- Audit events.

Use foreign keys, appropriate indexes, unique constraints, and transactions.

Implement pagination using suitable cursors.

Store timestamps consistently in UTC.

Use Drizzle migrations.

Do not perform destructive production schema changes automatically.

Create development seed data that does not contain real user secrets.

Document the schema and relationships.

Implement backup, restore, retention, and deletion procedures.

---

## 26. Shared API contracts

All clients must communicate with a single, versioned backend API.

Generate OpenAPI documentation from the backend.

Generate or maintain validated API clients for:

- TypeScript.
- Kotlin.

Keep shared event contracts in a language-independent representation where practical.

Generate or synchronize platform models rather than manually duplicating incompatible definitions.

Document:

- HTTP methods.
- Endpoints.
- Request schemas.
- Response schemas.
- Authentication.
- Error codes.
- Pagination.
- WebSocket events.
- Event acknowledgment behavior.
- Retry requirements.
- Authorization.

Implement contract tests that detect breaking changes.

Do not allow the web, desktop, and Android applications to evolve incompatible APIs.

---

## 27. Desktop application requirements

Begin desktop implementation after the web application's core functionality is verified.

Reuse appropriate React UI components and shared TypeScript packages.

Use native Rust functionality for platform integration.

Implement:

- Native application window.
- Custom title bar where appropriate.
- Native file picker.
- Drag-and-drop media.
- Local media playback.
- Local media library.
- Secure credentials.
- Native notifications.
- System tray.
- Window state persistence.
- Global shortcuts.
- Push-to-talk shortcut.
- Fullscreen.
- Native screen sharing where required.
- System audio capture where supported.
- Automatic updates with signed releases.
- Local caching.
- Download management.
- Configurable launch behavior.

Do not enable unnecessary filesystem, shell, or operating-system permissions.

Configure Tauri capabilities using least privilege.

Use Windows as the initial release target.

Produce a Windows installer and document all prerequisites.

Test Linux and macOS separately before marking them supported.

---

## 28. Android application requirements

Begin Android implementation after the shared backend API and core web experience are stable.

Create a genuine native Kotlin + Jetpack Compose application with responsive, native-friendly interactions.

Use a feature-oriented architecture, with separation between:

- Presentation.
- Application logic.
- Domain models.
- Data access.
- Platform services.

Implement:

- Authentication.
- Profiles.
- Friends.
- Messaging.
- Notifications.
- Rooms.
- Watch parties.
- Synchronized media playback.
- LiveKit voice and video.
- Screen sharing where supported.
- Native file selection.
- Subtitles.
- Media uploads.
- Local caching.
- Offline message queue.
- Data Saver.
- Picture-in-picture.
- Background audio where permitted.
- Push notifications.
- Landscape cinema mode.
- Android media controls.
- Network transition handling.

Use Kotlin integrations only where necessary.

Avoid unnecessary background battery usage.

Handle Android lifecycle events and permission changes.

Test on low-end devices, emulators, and physical hardware when available.

Produce installable APKs and release AABs.

Never claim physical-device testing was performed if only emulator testing was available.

Do not implement iOS.

---

## 29. Notifications

Implement unified notification preferences.

Support:

- Friend requests.
- Room invitations.
- Direct messages.
- Mentions.
- Media processing completion.
- Relevant account events.

Use:

- In-app notifications.
- Web Push where supported.
- Native desktop notifications.
- Firebase Cloud Messaging for Android when configured.

Implement notification grouping, unread state, read state, and user preferences.

Do not require Firebase credentials for unrelated functionality.

---

## 30. Security and privacy

Security must be considered throughout implementation.

Implement appropriate protections against:

- Unauthorized resource access.
- IDOR.
- SQL injection.
- XSS.
- CSRF.
- SSRF.
- Credential stuffing.
- Brute force attacks.
- Session theft.
- Malicious file uploads.
- Path traversal.
- WebSocket authorization bypass.
- Token replay.
- Browser session escape.
- Uncontrolled resource consumption.

Apply:

- HTTPS.
- Secure session handling.
- Strict input validation.
- Access control.
- Content Security Policy.
- Secure headers.
- Restricted CORS.
- Rate limiting.
- Signed media URLs.
- File validation.
- Least-privilege infrastructure.
- Dependency vulnerability scanning.
- Secret scanning.

Do not log passwords, tokens, private messages, or unnecessary personal data.

Use private rooms by default.

Require explicit permission before enabling microphones, cameras, screen sharing, or recording.

Do not implement hidden recording.

Implement configurable data retention, account deletion, and media deletion.

Document security limitations and the threat model.

---

## 31. External services and required credentials

Prefer free and open-source solutions during development.

Create `docs/API_SETUP.md` with exact setup instructions.

Potential services include:

| Service | Purpose |
|---|---|
| PostgreSQL | Persistent database |
| Redis | Cache and queues |
| LiveKit | Real-time media |
| S3/R2 | Private media storage |
| TMDB | Movie metadata |
| Resend or SMTP | Email delivery |
| Google OAuth | Optional sign-in |
| Firebase | Android push notifications |
| Sentry | Optional monitoring |
| TURN service | Media connectivity |
| VPS | Production services |
| Domain | Public deployment |

For each service, document:

- Whether it is required or optional.
- Development alternative.
- Official website.
- Account creation instructions.
- Required credentials.
- Environment variable names.
- Configuration steps.
- Testing procedure.
- Free-tier limitations.
- Potential costs.
- Self-hosted alternative.
- Security requirements.

Do not request every credential at the beginning.

Request services when the relevant milestone requires them.

When credentials are needed, explain:

1. What service is required.
2. Why it is required.
3. Where to obtain it.
4. Which exact values are necessary.
5. Where I should store them locally.
6. Whether it costs money.
7. Whether a local alternative exists.

Do not ask me to paste secrets into public chats or commit them to Git.

---

## 32. Environment configuration

Maintain validated environment configuration.

Example server-side variables:

```text
NODE_ENV=
API_PORT=
DATABASE_URL=
REDIS_URL=
AUTH_SECRET=
WEB_ORIGIN=
PUBLIC_API_URL=

LIVEKIT_URL=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=

S3_ENDPOINT=
S3_REGION=
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=

TMDB_API_TOKEN=

SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=
MAIL_FROM=

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=

BROWSER_SERVICE_URL=
BROWSER_SERVICE_SECRET=
```

Adapt the names to the implemented integrations.

Separate public frontend configuration from server secrets.

Validate required variables on startup.

Optional integrations must fail gracefully when not configured.

Use development-only credentials for local infrastructure.

Never include real secrets in `.env.example`.

---

## 33. Local development experience

Make the project straightforward to run.

Create documented commands for:

- Installing dependencies.
- Starting local infrastructure.
- Starting the API.
- Starting the web application.
- Running the desktop application.
- Running Android.
- Applying migrations.
- Seeding development data.
- Running linting.
- Running formatting.
- Running tests.
- Building production releases.

Provide root scripts equivalent to:

```bash
pnpm install
pnpm infra:up
pnpm db:migrate
pnpm db:seed
pnpm dev
pnpm dev:web
pnpm dev:api
pnpm dev:desktop
pnpm dev:android
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Only document commands that actually exist and work.

Provide PowerShell-compatible instructions for Windows development.

Document Android SDK, Java/Gradle, Rust, Node.js, Docker, and native desktop build prerequisites.

Create setup validation scripts to detect missing prerequisites.

Allow developers to run the basic application without purchasing external services.

---

## 34. Docker and deployment

Provide Docker Compose configuration for necessary local infrastructure.

Include appropriate services such as:

- PostgreSQL.
- Redis.
- LiveKit.
- Local S3-compatible storage.
- Local email testing service.
- API.
- Optional media worker.
- Optional browser worker.

Use health checks and persistent development volumes.

Separate optional expensive services using Docker Compose profiles.

For production, document:

- Frontend hosting.
- Backend hosting.
- Database hosting.
- Redis.
- Object storage.
- LiveKit deployment.
- TURN configuration.
- Required TCP/UDP connectivity.
- TLS certificates.
- Reverse proxy.
- DNS.
- Firewall configuration.
- Worker deployment.
- Backups.
- Monitoring.
- Rollback procedures.

Do not deploy persistent WebSocket or media infrastructure to environments that do not support its operational requirements.

A static or appropriately hosted frontend is acceptable, while the backend and media infrastructure run on compatible services.

Maintain a deployment architecture diagram.

---

## 35. Infrastructure cost optimization

Optimize for an initially small private user base.

Create `docs/COSTS.md` containing:

- Local development costs.
- Estimated two-user deployment costs.
- Database costs.
- Object storage costs.
- Media bandwidth costs.
- TURN relay costs.
- Cloud browser costs.
- Transcoding costs.
- Monitoring costs.
- Scaling assumptions.

Distinguish free software from free hosting.

Do not promise unlimited free streaming.

Implement:

- Browser session idle shutdown.
- Storage quotas.
- Upload size limits.
- Processing concurrency limits.
- Media bandwidth controls.
- Automatic cleanup policies.
- Configurable maximum room sizes.

Avoid unnecessary always-running services.

Explain when upgrading infrastructure becomes necessary.

---

## 36. Testing and quality assurance

Testing is mandatory.

### Backend

Implement unit and integration tests for:

- Authentication.
- Authorization.
- Room permissions.
- Invitations.
- Friendship rules.
- Message persistence.
- Playback synchronization.
- Upload security.
- LiveKit token authorization.
- Input validation.
- Reconnection recovery.

### Web

Use unit tests and Playwright end-to-end tests for:

- Registration.
- Login.
- Room creation.
- Joining from a second browser context.
- Chat.
- Movie selection.
- Playback synchronization.
- Responsive layouts.
- Settings.
- Error states.
- Reconnection.

### Desktop

Implement:

- Rust unit tests.
- Native command authorization tests.
- Local media tests.
- Installer smoke tests.
- Platform media compatibility checks.

### Android

Implement:

- Kotlin unit tests.
- Widget tests.
- Integration tests.
- Authentication tests.
- Room and playback tests.
- Lifecycle tests.
- Network interruption tests.

### Cross-platform

Verify:

- Web ↔ Web.
- Web ↔ Desktop.
- Web ↔ Android.
- Desktop ↔ Android.
- Android ↔ Android.
- Desktop ↔ Desktop.

Ensure every client sees consistent room state and message history.

Test with at least two separate users and isolated sessions.

For media features requiring hardware, clearly identify automated versus manual tests.

Do not mark a feature as tested merely because the project compiles.

---

## 37. Performance requirements

Create measurable performance budgets.

Monitor:

- Initial JavaScript bundle size.
- Time to interactive.
- Core Web Vitals.
- API latency.
- Database query performance.
- Socket event latency.
- Memory usage.
- Desktop startup time.
- Android startup time.
- Android APK size.
- Battery usage.
- Playback drift.
- Reconnection time.
- Media bandwidth.
- Cloud browser CPU and memory usage.

Prefer server-rendered or lightweight initial content where beneficial.

Avoid loading media infrastructure on pages that do not require it.

Set an initial target of a small application shell and responsive interaction on low-end devices.

Measure performance before making claims.

Record benchmarks, test environments, results, and regression thresholds in `docs/PERFORMANCE.md`.

---

## 38. Accessibility

Target WCAG 2.2 AA for applicable web features.

Implement:

- Keyboard navigation.
- Visible focus indicators.
- Screen reader labels.
- Accessible dialogs.
- Accessible tooltips.
- Appropriate text contrast.
- Sufficient touch target sizes.
- Reduced-motion support.
- Logical tab order.
- Semantic markup.
- Accessible player controls.
- Captions and subtitle support.

Do not communicate important states using color alone.

Test web accessibility with automated tools and manual keyboard navigation.

Support appropriate Android accessibility semantics.

---

## 39. CI/CD

Create GitHub Actions workflows for:

- TypeScript linting.
- Formatting verification.
- Type checking.
- Backend tests.
- Web tests.
- End-to-end tests.
- Android Gradle lint (`lintDebug`).
- Android Gradle unit tests (`testDebugUnitTest`).
- Rust formatting.
- Rust linting.
- Rust tests.
- Dependency scanning.
- Secret scanning.
- Build verification.
- Docker image builds.

Configure workflows to run relevant jobs based on changed files where appropriate.

Use operating-system-specific runners for desktop builds.

Cache dependencies safely.

Create signed production release workflows when signing credentials are available.

Do not publish application binaries, container images, or releases without appropriate configuration and authorization.

---

## 40. Observability and administration

Provide structured logs and useful operational metrics.

Implement:

- API health endpoint.
- Readiness checks.
- Dependency health monitoring.
- Database connection monitoring.
- Queue health.
- Media service health.
- Active room count.
- Browser session count.
- Storage usage.
- Transcoding failure information.
- Error tracking.

Create a restricted administration interface for:

- Managing users.
- Reviewing reports.
- Managing rooms.
- Viewing service health.
- Viewing resource usage.
- Managing storage limits.
- Terminating abusive browser sessions.
- Managing feature flags.

Protect administration endpoints with strong authorization.

Do not expose sensitive user conversations unnecessarily.

---

## 41. Implementation roadmap

Follow this order.

### Phase 0 — Foundation and architecture

- Inspect project directory.
- Initialize Git.
- Verify toolchain.
- Establish monorepo.
- Create documentation.
- Define database architecture.
- Define shared contracts.
- Establish security requirements.
- Create branding assets.
- Establish design tokens.
- Configure local infrastructure.
- Configure initial CI.

Acceptance criteria: The repository is organized, documented, version-controlled, and has a verified development setup.

### Phase 1 — Backend foundation and web application

- Create NestJS API.
- Connect PostgreSQL and Redis.
- Implement migrations.
- Implement authentication.
- Implement user profiles.
- Implement authorization.
- Create Next.js application.
- Implement design system.
- Create navigation.
- Implement account screens.
- Establish responsive layouts.

Acceptance criteria: Users can register, authenticate, manage profiles, and use the web application against a real backend.

### Phase 2 — Web rooms and messaging

- Implement room management.
- Implement invitations.
- Implement room permissions.
- Implement Socket.IO.
- Implement persistent chat.
- Implement friends and presence.
- Implement direct messages.
- Implement notifications.

Acceptance criteria: Two separate browser sessions can join a private room and communicate reliably.

### Phase 3 — Web watch-party and media experience

- Implement media-source abstraction.
- Implement video player.
- Implement direct video URLs.
- Implement synchronized playback.
- Implement local file synchronization.
- Implement LiveKit.
- Implement voice and video.
- Implement screen sharing.
- Implement cinema mode.
- Implement queues.
- Implement Data Saver.
- Implement reconnection.

Acceptance criteria: Two users can watch compatible media together while chatting or using voice communication.

### Phase 4 — Web media library and browser infrastructure

- Implement private uploads.
- Implement storage.
- Implement FFmpeg worker.
- Implement HLS processing.
- Implement subtitles.
- Implement watch history.
- Implement watchlists.
- Implement optional metadata discovery.
- Implement isolated shared browser.
- Secure and test browser isolation.

Acceptance criteria: Supported advanced media sources work, and the complete web feature matrix accurately reflects tested capabilities.

### Phase 5 — Windows desktop application

- Create Tauri application.
- Integrate shared React UI.
- Connect unified backend.
- Implement authentication.
- Implement native secure storage.
- Implement room and media functionality.
- Implement native file handling.
- Implement desktop notifications.
- Implement native capture integrations where required.
- Implement system tray.
- Implement shortcuts.
- Implement installer.
- Verify web-to-desktop functionality.

Acceptance criteria: A Windows user can install the application and participate in rooms with web users.

### Phase 6 — Native Kotlin/Compose Android application

- Create Android Gradle + Jetpack Compose project (`apps/android`).
- Implement Kotlin API/SSE models matching `packages/contracts/`.
- Implement shared design tokens.
- Implement navigation.
- Implement authentication.
- Implement profiles and friends.
- Implement messaging.
- Implement rooms.
- Implement synchronized playback.
- Integrate LiveKit.
- Implement Android media permissions.
- Implement Data Saver.
- Implement local caching.
- Implement Android-specific capabilities.
- Implement notifications.
- Build APK and AAB.
- Verify cross-platform compatibility.

Acceptance criteria: Android users can participate in the same rooms as web and desktop users.

### Phase 7 — Advanced functionality and feature parity

- Resolve cross-platform differences.
- Improve browser sharing.
- Improve local media handling.
- Improve offline functionality.
- Implement remaining personalization.
- Implement remaining administrative functionality.
- Add optional enhancements.
- Update feature matrix.

Acceptance criteria: Supported features behave consistently across platforms, with clearly documented platform limitations.

### Phase 8 — Production hardening and release

- Conduct security review.
- Perform performance benchmarking.
- Test poor-network scenarios.
- Complete accessibility review.
- Test cross-platform workflows.
- Test backup and restore.
- Configure production deployment.
- Configure release pipelines.
- Complete documentation.
- Prepare application packages.
- Create release notes.
- Resolve critical and high-priority issues.

Acceptance criteria: The project has verified builds, documented deployment, known limitations, and a reproducible release process.

Do not start developing all client interfaces simultaneously.

Early technical prototypes for risky desktop or Android media features are allowed to validate architecture, but full client development must follow the web-first sequence.

---

## 42. Definition of done

A feature is complete only when:

- Implementation is functional.
- Relevant backend authorization is enforced.
- Error handling exists.
- Loading states exist.
- Edge cases are handled.
- Platform compatibility is understood.
- Applicable tests pass.
- Documentation is updated.
- Feature matrix is updated.
- Known limitations are documented.
- No unnecessary placeholders remain.
- Relevant code has been reviewed.
- A meaningful Git commit exists.

If any criterion is missing, record the feature as implemented but not fully verified, or as incomplete.

Do not declare the entire project finished while essential functionality remains untested.

---

## 43. README requirements

Create a comprehensive root README containing:

- Project name and logo.
- Project description.
- Screenshots when available.
- Features.
- Supported platforms.
- Architecture overview.
- Technology stack.
- Repository structure.
- System requirements.
- Installation instructions.
- Environment setup.
- Database setup.
- Local development.
- Web development.
- Desktop development.
- Android development.
- Testing commands.
- Deployment instructions.
- External API setup.
- Troubleshooting.
- Known limitations.
- Security considerations.
- Progress and roadmap links.
- Contribution guidelines.

Each application must also have its own README explaining platform-specific setup, commands, architecture, and limitations.

Keep documentation current with actual implementation.

Do not include fake screenshots, unverified performance claims, or badges implying nonexistent successful builds.

---

## 44. Development communication

At the end of each meaningful development milestone, report:

### Completed

Describe actual completed functionality.

### Verified

List commands executed, tests passed, and features manually verified.

### In progress

Describe current unfinished tasks.

### Remaining

List the next important tasks.

### Issues

Describe discovered bugs, limitations, or architectural concerns.

### Blockers

Explain anything that requires external services, credentials, hardware, or my intervention.

### Required from me

Provide precise instructions for any action I need to take.

### Git

Provide the latest relevant commit hash and commit message.

### Next step

State the next task that should be implemented according to the roadmap.

Keep reports concise but technically useful.

Do not repeatedly ask whether you should continue when the next task is already defined.

Work through the roadmap in manageable, verified milestones.

If your execution or context limits prevent completing a milestone, leave the repository in a recoverable state and update the documentation so another session or agent can resume.

---

## 45. Start now

Begin with Phase 0 immediately.

Your first actions must be:

1. Inspect the current project directory.
2. Inspect existing Git status and files.
3. Check installed development tools.
4. Verify current stable technology versions and compatibility.
5. Identify critical architectural risks.
6. Establish the monorepo structure.
7. Initialize Git if needed.
8. Create AGENTS.md.
9. Create README.md.
10. Create architecture and roadmap documentation.
11. Create progress, completed, remaining, issue, and blocker tracking.
12. Create the feature matrix.
13. Create the initial design system and branding direction.
14. Configure development environment examples.
15. Configure the minimum required local infrastructure.
16. Establish initial automated checks.
17. Run verification commands.
18. Create the initial meaningful Git commit.
19. Update all progress documentation.
20. Proceed into the first backend and web implementation tasks.

Do not respond with only another proposed plan.

Start building the actual project.

Make reasonable, reversible decisions independently. Document them.

Ask me for external credentials or major irreversible decisions only when they are genuinely required.

Build this as a serious long-term product: reliable, visually excellent, secure, optimized, cross-platform, and maintainable.

The final goal is one complete ecosystem consisting of a web application, a Tauri/Rust desktop application, and a native Kotlin/Jetpack Compose Android application, all connected to the same secure backend.
