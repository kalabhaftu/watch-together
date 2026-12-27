# Stitch ideas for Watch on the web

**Deferred for product review.** Stitch-only ideas are recorded here for the owner to choose after the master development brief is built. Do not schedule implementation solely from this inventory. Requirements that also appear in the master brief remain on the main roadmap. Work already implemented stays in place.

The inventory below records ideas from the design export and earlier source reviews. Its historical implementation notes may lag the [feature matrix](FEATURE_MATRIX.md). The ideas include screening schedules and reminders, short room codes and live room summaries, participant buffering and recovery indicators, playback ducking and caption preferences, shareable screening cards and friend watchlists, room permissions, discovery collections, richer friend activity, additional media providers, account sign-in and security options, onboarding device checks, and notification preferences. Some of these already have independent implementations.

Source review on 2026-12-20. Screen names refer to the [Stitch export](../design_rewrite/stitch_cinemasync_desktop_web/), including the corresponding `_mobile` layouts. These are product ideas for the same responsive web client. The [feature matrix](FEATURE_MATRIX.md) tracks implementation and verification.

## Highest-value additions

| Reference screens | Opportunity | Current boundary |
| --- | --- | --- |
| `create_schedule_room`, `home`, `notifications` | Schedule a screening in local time, collect RSVPs, export a calendar event and deliver reminders. | [Room screenings](decisions/0078-room-screenings.md) implement this for existing rooms in Web/API source. Migration 0059 and runtime verification remain pending. |
| `rooms`, `home_mobile` | Join by short code and distinguish active screenings from saved rooms. | [Room summaries](../packages/contracts/room-summary.ts) count members, including people away from the room. Live viewer counts, current titles and positions need authorized session data. Existing [invite links](../apps/api/src/rooms/room-links.controller.ts) already support a single use and expiry. Never truncate an invitation secret into a public code. |
| `watch_room_reconnecting`, `watch_together_main_room` | Show which participants are buffering or out of sync and offer a targeted recovery action. | Local drift checks and [browser network estimates](decisions/0030-browser-connection-estimate.md) cannot establish other participants’ drift, packet loss or sync state. Collect short-lived per-device reports before displaying those values. |
| `settings_mobile`, `watch_room_fullscreen_cinema` | Lower film volume while friends speak, remember caption preferences and offer high-contrast caption backing. | Room voice activity and [local subtitles](decisions/0021-web-local-subtitle-files.md) provide starting points. Web remembers local subtitle display preferences on the device. Opt-in audio ducking is implemented in Web and desktop source for local video and YouTube, with user volume restored after speech or call end. Live audio remains unverified. See [ADR 0093](decisions/0093-voice-playback-ducking.md). Provider-controlled captions may have different capabilities. |
| `messages_active_thread_mobile`, `friends`, `watchlist_history` | Share an actionable screening card in a conversation and maintain a watchlist with a friend outside a room. | [Targeted invitations](decisions/0010-recipient-targeted-room-invitations.md) can support an invite flow. [Shared lists](decisions/0004-personal-and-shared-watchlists.md) belong to rooms. A persistent card needs expiry, revocation and membership checks. Keep private history separate. |

## Other gaps and constraints

- **Room permissions.** Friends-only joining is implemented in the API and Web settings page under [ADR 0168](decisions/0168-friends-only-room-joins.md). Workspace navigation and live verification remain open. Guest queue suggestions and playback rights have separate controls. Any room-wide voice or camera limit needs server enforcement.
- **Discovery and library.** Genre browsing and curated collections would extend search and trending. [TMDB](decisions/0008-optional-tmdb-discovery.md) provides catalog metadata. Starting a screening from a title still requires a playable source. Only show HDR, audio tracks or subtitle languages verified for that source. Library uploads already support [resumption with the same file](../apps/web/src/app/media-library/resolve-media-upload-session.ts). Keep upload bytes separate from processing estimates.
- **Social activity.** Friend profiles in the references show mutual friends, bios, locations and live viewing activity. [Friend presence](../apps/api/src/social/friendships.service.ts) exposes privacy-filtered status and last-seen data. Sharing room names or watched titles needs explicit consent and access checks. Group DMs, DM reactions, direct calls and missed-call notifications are distinct from room chat reactions and room voice.
- **Media and control.** The source picker suggests Vimeo, Plex and Jellyfin integrations. [YouTube](decisions/0073-youtube-embed-playback.md) and [local host streaming](decisions/0067-host-streaming-local-room-files.md) have their own paths. The [shared browser](decisions/0074-isolated-shared-browser.md) is gated by configuration and room membership. Its controller model does not grant control of a participant’s shared desktop. Browser and device support determine tab audio and screen capture availability on mobile.
- **Account and preferences.** Apple and Google sign-in, authenticator-based two-factor authentication, device preflight during onboarding and automatic muting of alerts during screenings are additional workflows. Preserve the existing email verification flow and session management. Avoid claiming successful device checks before a user grants permission.

## Responsive details worth keeping

The mobile inbox and active thread are separate views. Preserve back navigation and drafts when switching. Keep player controls reachable while switching between chat, queue and people, including when the keyboard is open. The exported bottom navigation changes destinations from screen to screen. Use consistent destinations and keep secondary pages reachable. Treat fullscreen overlays as conditional on browser support.

## Explicit flows shown in the design export that are not implemented

| Design screen | Unbuilt behavior | Current source / boundary |
| --- | --- | --- |
| `create_schedule_room` and `create_schedule_room_mobile` | Schedule a room for later, collect RSVPs and send reminders. | [Room screenings](decisions/0078-room-screenings.md) schedule events in existing rooms. [Creating a room and scheduling](decisions/0084-create-room-with-screening.md) is available in Web source and awaits interactive verification. |
| `messages_active_thread_mobile` | Start a one-to-one voice or video call from a direct-message thread and show missed calls. | [ADR 0132](decisions/0132-direct-calls.md) adds the API, shared contract, Web transport, media adapter, state hook and opt-in notification transport. Call controls and notification presentation remain to be integrated. |
| `discover_detail_modal` | Start a Watch room preloaded with the selected catalog title. | [Catalog room creation](decisions/0095-create-room-from-catalog.md) prefills an editable room name. The user supplies a playable link separately. Interactive verification remains open. |
| `authentication` (Onboarding panel) | First-run audio-input and default room-privacy setup. | Not implemented. This appears to be optional onboarding; current room, call, media and permission flows stay available without it. |

The separate source-selection mockup does not require a new route: room Add media, local-file selection, screen sharing and the gated Virtual browser already cover those entry points. The `_mobile` exports remain responsive-Web references and do not add native Android scope.
