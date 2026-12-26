# WatchParty web port gaps

**Remote queue lists:** Web source supports bounded HTTPS text-list loading into the import preview under [ADR 0125](decisions/0125-remote-queue-url-lists.md). Native controls and live verification remain open.

**Room title colors:** Web/API source supports owner-managed colors under [ADR 0123](decisions/0123-room-title-colors.md). Native controls and live verification remain open.

**Viewer playheads:** Web/API source now supports opt-in position reporting and a median group estimate under [ADR 0122](decisions/0122-room-viewer-playheads.md). Live verification remains pending.

**Temporary rooms:** Web/API source supports fixed 24-hour expiry and owner promotion under [ADR 0121](decisions/0121-temporary-room-lifecycle.md). The reference uses inactivity-based expiry. Live verification and native controls remain open.

**Explicit room deletion:** Web/API source supports owner-confirmed room deletion under [ADR 0120](decisions/0120-explicit-room-deletion.md). Temporary room expiry and promotion remain open.

**Room-specific media picks:** [ADR 0119](decisions/0119-room-media-picks.md) adds owner-curated picks from the room watchlist. Remote media-list fetching remains excluded.

**Private room links:** Owner-managed custom slugs and member-only Web resolution are implemented under [ADR 0118](decisions/0118-private-room-slugs.md). Slugs do not grant access. Room-specific media suggestions remain open.

**Playback and queue events:** Web/API source now interleaves bounded playback and queue events with chat under [ADR 0117](decisions/0117-room-playback-activity-timeline.md). Live verification remains open.

**Room chat timestamps:** Web now supports opt-in playback times alongside messages under [ADR 0116](decisions/0116-room-chat-playback-times.md). Playback and queue events in the chat timeline remain open.

**Desktop room chat clearing:** Desktop now includes owner-confirmed bulk clearing through the typed Tauri command. Desktop TypeScript and offline locked Cargo checks passed. Native runtime verification remains open.

**Room chat clearing:** Web/API source now supports owner-confirmed clearing by author or entire room, in batches of 500. Runtime verification remains open. See ADR 0108.

**Recent port work:** Searchable emoji insertion is in Web and desktop chat composers. Web low-memory mode reduces chat overscan and defers optional discovery artwork. Runtime verification remains open. Platform administration is Web-only.

Source comparison on 2026-12-20 against the sibling `watchparty` checkout at `24f23f1a`. This inventory records differences in user-visible behavior. It does not schedule work or establish runtime support. See [Progress](PROGRESS.md) for current status, [Feature matrix](FEATURE_MATRIX.md) for existing coverage and [ADR 0002](decisions/0002-watchparty-port-and-free-features.md) for the selective port decision.

Reference paths below start at `watchparty/src/components/` unless they begin with `server/` or `src/`. Watch's room UI lives in `apps/web/src/app/rooms/[id]/`. “Missing” means no corresponding web flow was found. “Partial” means Watch already covers part of the workflow or uses different permissions.

## Rooms and accounts

| Status | Difference | Reference source |
| --- | --- | --- |
| Partial | Guest accounts can create rooms and join with generated, editable identities. Invite-link guests can watch and promote to a guest account. Automatic 30-day guest expiry with owned-room handoff/deletion is implemented in the API and locally smoke-tested; interactive and VPS verification remain. | `Pages/Pages.tsx`, `App/App.tsx`, `server/server.ts` (`/generateName`) |
| Partial | The Web `/create?video=...` flow creates a room with an optional initial source through the API. The reference Discord room-creation command remains missing. | [Room creation from a link](decisions/0080-room-creation-from-link.md), `Create/Create.tsx`, `server/discordBot.ts` |
| Partial | Watch has durable rooms, ownership transfer and member departure. The reference also has temporary rooms that expire after inactivity, promotion to permanent rooms and explicit room deletion. | `Modal/PermanentRoomModal.tsx`, `TopBar/TopBar.tsx`, `server/cleanup.ts` |
| Partial | Watch has editable room details, invitations, passwords and capacity. Missing custom room slugs (`/r/…`), title colors and a room-specific default media catalog. | `Settings/SettingsModal.tsx`, `src/index.tsx` |
| Partial | Verified account email changes are implemented in Web/API source. Google or Facebook sign-in and Discord linking remain missing. Any integration must preserve first-party sessions. | `Modal/ProfileModal.tsx`, `Modal/LoginModal.tsx`, `Discord/Discord.tsx`, `server/server.ts` |

## Watching together

| Status | Difference | Reference source |
| --- | --- | --- |
| Partial | Current members can suggest queue links for owner approval. The owner still controls the queue and source. Owners can enable current-source playback controls for members under [ADR 0081](decisions/0081-room-playback-permissions.md). Runtime verification remains pending. Watch's lock pauses new joins and invitations. | [Room queue suggestions](decisions/0079-room-queue-suggestions.md), `Settings/SettingsModal.tsx`, `server/room.ts`. Compare `room-access-panel.tsx`, `playback-player-view.tsx` |
| Partial | Watch accepts individual YouTube links. [Pasted URL-list import](decisions/0101-pasted-queue-import.md), [playlist browsing](decisions/0102-youtube-playlist-browsing.md) and [keyword search](decisions/0103-youtube-keyword-search.md) are in Web and desktop source. Remote text-list fetching and sample media choices remain open. TMDB discovery covers a different catalog. | `ComboBox/ComboBox.tsx`, `SearchComponent/SearchComponent.tsx`, `src/utils/examples.ts`, `server/server.ts` (`/youtubePlaylist`) |
| Partial | Direct playback and HLS exist. No equivalent dedicated MPEG-DASH player for `.mpd` streams was found. | `App/App.tsx` (`isDash`). Compare `use-hls-media-source.ts` |
| Missing | WebTorrent magnet playback, optional stream-provider lookup and multi-file selection. Requires a separate product and privacy review before adoption. | `App/App.tsx`, `SearchComponent/SearchComponent.tsx`, `Modal/MultiStreamModal.tsx` |
| Partial | Watch synchronizes playback against the room clock. Web and desktop now have a [local catch-up control](decisions/0098-local-playback-catch-up.md). The reference also displays individual viewers' playheads and estimates a group position. | `VideoChat/VideoChat.tsx` (`tsMap`), `Controls/Controls.tsx`, `App/App.tsx` (`getLeaderTime`) |
| Partial | Local captions, saved subtitle tracks for shared uploads and [local subtitle URL loading](decisions/0104-local-subtitle-urls.md) exist. Independent room subtitle uploads for other sources and OpenSubtitles search and download remain open. | `Modal/SubtitleModal.tsx`, `server/server.ts`. Compare `subtitle-controls.tsx`, `shared-subtitle-selector.tsx` |
| Partial | Watch supports matched files, LiveKit host streaming, screen sharing and server-processed library uploads. Missing device-side conversion with source audio selection, direct peer byte-range sharing and selectable HLS relay for live file or screen sharing. | `Modal/FileShareModal.tsx`, `Modal/ScreenShareModal.tsx`, `src/utils/clientTranscode.ts`, `src/utils/p2pRangeShare.ts`, `src/utils/hlsPublisher.ts` |
| Partial | Watch has a shared-browser panel and controller handoff, enabled on the staging VPS only for a small test group. Web navigation input and local audio mute are implemented in source under [ADR 0082](decisions/0082-shared-browser-navigation-and-hardening.md). The supervisor supports an operator-selected screen preset; the staging VPS uses `1280x720@30` with one worker and two CPUs. Per-session quality and region selection remain open. Keep production/general access gated per [ADR 0074](decisions/0074-isolated-shared-browser.md) and [ADR 0075](decisions/0075-shared-browser-supervisor-egress.md). | `Modal/VBrowserModal.tsx`, `App/App.tsx`. Compare `shared-browser-panel.tsx` |

## Chat, moderation and help

| Status | Difference | Reference source |
| --- | --- | --- |
| Partial | Watch supports author edits and deletion, member removal and bans. Owners can disable chat or delete messages under [ADR 0083](decisions/0083-room-chat-moderation.md). Clearing one person's history or the entire chat remains open. | `Settings/SettingsModal.tsx`, `UserMenu/UserMenu.tsx`, `server/room.ts` |
| Partial | The reference shows the playback time alongside messages and interleaves playback and queue events with chat. Interactive media cards appear in the queue and search results. Watch has a separate activity feed. | `Chat/Chat.tsx`, `ChatVideoCard/ChatVideoCard.tsx` |
| Partial | [Background room chat sound](decisions/0099-background-room-chat-sound.md) is opt-in on Web and desktop. [HTTPS chat links](decisions/0105-chat-https-links.md) are in Web and desktop source. The reference also includes a searchable emoji picker, arbitrary emoji reactions and automatic remote image rendering. Watch has six reaction options, private attachment previews and separate notification preferences. Remote previews would need privacy controls. | `Chat/Chat.tsx`, `Settings/SettingsModal.tsx`. Compare `packages/contracts/room-reactions.ts` |
| Partial | [Help and connection diagnostics](decisions/0100-help-and-connection-diagnostics.md) are in Web and desktop source. Service statistics and time-series views remain open and require restricted access. Keep operational data access restricted. | `src/index.tsx`, `Pages/Pages.tsx`, `Debug/Debug.tsx`, `server/server.ts` |

## Deliberate exclusions

The reference also has subscription checkout, billing management, paid capacity and browser tiers, subscriber badges, colored names and a paid Discord role. ADR 0002 excludes paid gates. Firebase session handling, browser-stored credentials, the reference VM permission model and provider-specific infrastructure are implementation choices to leave behind. The inventory grants no additional playback rights or permission to bypass provider controls.
