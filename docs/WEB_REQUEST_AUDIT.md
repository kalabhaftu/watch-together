# Web room request audit

This audit covers the historical web requests in the supplied goal. Source references describe implementation, and the verification notes identify what was exercised locally.

| Request | Implementation and evidence |
| --- | --- |
| Activities and catalogs in the player | `room-workspace.tsx` and `room-activity-picker.tsx` render the activity picker and selected activity in the stage. `video-directory-view.tsx` and `youtube-player-browse.tsx` render catalog browsing there. The media dialog selects a stage. |
| Discover without searching | `featured-films.ts` supplies Archive suggestions and resolves public MP4 metadata on selection. `youtube-discovery.ts` supplies curated YouTube topics. The channel endpoint serves an interleaved IPTV snapshot while refreshing. `featured-channels.ts` supplies a smaller fallback if the endpoint is unavailable. |
| IPTV layout and pagination | `player-browse-header.tsx` places search beside the heading when space permits. `video-directory-view.tsx` places source notes and paging below a responsive grid. Artwork stays within each card and has a fallback. |
| Drawing and eraser | `use-room-board-commands.ts` keeps pending strokes visible while commands save and retries revision conflicts. `room-play-activity-panel.tsx` includes a stroke eraser, undo and clear. Erasing removes whole strokes. |
| Shared link | `room-play-activity-panel.tsx` explains that the HTTPS link opens separately for each participant. `shared-link-stage.tsx` embeds eligible pages and offers an external link when embedding is blocked. Sign-ins and scrolling are not synchronized. |
| Activity navigation and controls | `room-workspace.tsx` exposes Activities immediately and switches to newly detected sessions. `room-activity-controls.tsx` and the activity panel supply icons for options, ending and browsing. |
| Waiting for players | `room-activity-lobby.tsx` shows an open lobby and player names. `room-play-activities.service.ts` starts competitive games after at least two players join and the joining window elapses. Free activities start immediately. |
| Small screens and viewport | `room-workspace.css` and `mobile-web.css` constrain the stacked conversation and its history, reserve room for the mobile dock, and match the fullscreen action to the stage toolbar. |
| Empty and failed playback | `room-empty-player.tsx` provides the link entry and Add media action. `playback-player-view.tsx` uses the empty player after clearing playback and keeps loading and failure messages in the stage. Local-only unloading also offers resume. |
| Rooms and Discover refresh | `refresh-cache.ts`, `room-dashboard.tsx` and `discovery-experience.tsx` reuse recent data while requesting fresh results. The room cache is scoped to the viewer. The cache is in memory and expires after two minutes. |
| Watchlist artwork and links | `watchlist-item-artwork.tsx` loads catalog posters with a fallback. `room-watchlist-items.tsx` and `personal-watchlist-panel.tsx` make the card itself a link. Non-catalog links may have no poster. |
| Sounds and unread badges | `use-notification-audio.ts`, `notification-sounds.tsx` and `use-room-chat-sound.ts` provide a soft tone for notifications, messages and room chat. `use-room-chat-attention.ts` counts unread room messages and clears the count when chat is focused. Audio requires a browser interaction. |
| Invitation links and codes | `room-invite-token.ts` generates 12-character random codes and accepts older tokens. `invite-link.ts` accepts codes and full links. Existing long links remain valid until revoked or expired. `copy-value-field.tsx` provides separate copy actions beside each value. |
| Guest names and entry | `guest-account.service.ts` generates an adjective and noun for the display name and username. `join-invite-flow.tsx` presents the primary guest action first. |
| Search and quality controls | `player-browse-layout.css` gives search inputs a full-width focus target. `room-empty-player.tsx` and `room-workspace.css` center Play. `hls-quality-control.tsx` and `playback-audio-track-control.tsx` use native selection menus to avoid clipping inside the settings panel. |
| Offline artwork | `public/offline.html` embeds the logo as SVG, so the offline page does not request an image. `pwa-shell-worker.js` updates the shell cache and retry reloads the original location. |

## Verification

The Web TypeScript check passed. The local channel endpoint returned 24 items on each of the first two pages, 4,336 saved channels in total, and 31 sports matches during the check. A headless Chrome check of the actual styles in a standalone layout confirmed aligned copy controls and a centered Play button at narrow and wide viewport sizes. The offline document rendered its inline SVG without image elements.

The layout check used a standalone fixture. Full authenticated, multi-user room interactions and native menu behavior still need a live browser check. Internet Archive metadata requests timed out in this environment, so public MP4 resolution and playback could not be confirmed here. Stream availability varies by browser and region.
