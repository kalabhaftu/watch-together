# WatchParty web port gaps

**Example sources:** The Web room source form now offers selectable WebM and HLS examples under [ADR 0186](decisions/0186-room-example-sources.md). External playback remains unverified. Magnet playback remains outside scope.

**Remote queue lists:** Web source supports bounded HTTPS text-list loading into the import preview under [ADR 0125](decisions/0125-remote-queue-url-lists.md). Native controls and live verification remain open.

**Room title colors:** Web/API source supports owner-managed colors under [ADR 0123](decisions/0123-room-title-colors.md). Native controls and live verification remain open.

**Viewer playheads:** Web/API source now supports opt-in position reporting and a median group estimate under [ADR 0122](decisions/0122-room-viewer-playheads.md). Live verification remains pending.

**Temporary rooms:** Web/API source supports fixed 24-hour expiry and owner promotion under [ADR 0121](decisions/0121-temporary-room-lifecycle.md). The reference uses inactivity-based expiry. Live verification and native controls remain open.

**Explicit room deletion:** Web/API source supports owner-confirmed room deletion under [ADR 0120](decisions/0120-explicit-room-deletion.md). Web also supports fixed 24-hour expiry and owner promotion.

**Room-specific media picks:** [ADR 0119](decisions/0119-room-media-picks.md) adds owner-curated picks from the room watchlist. Remote catalog fetching remains excluded.

**Private room links:** Owner-managed custom slugs and member-only Web resolution are implemented under [ADR 0118](decisions/0118-private-room-slugs.md). Slugs do not grant access. Room-specific picks and queue suggestions are implemented in Web source.

**Playback and queue events:** Web/API source now interleaves bounded playback and queue events with chat under [ADR 0117](decisions/0117-room-playback-activity-timeline.md). Live verification remains open.

**Room chat timestamps:** Web now supports opt-in playback times alongside messages under [ADR 0116](decisions/0116-room-chat-playback-times.md). Playback and queue events are also available in the Web chat timeline.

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
| Partial | Watch has durable rooms, ownership transfer, member departure, explicit deletion and owner-promotable 24-hour rooms. The reference expires temporary rooms after inactivity. | `Modal/PermanentRoomModal.tsx`, `TopBar/TopBar.tsx`, `server/cleanup.ts` |
| Partial | Watch has editable room details, invitations, passwords and capacity. Web also supports private slugs, title colors and owner-curated media picks. | `Settings/SettingsModal.tsx`, `src/index.tsx` |
| Partial | Verified account email changes are implemented in Web/API source. Google or Facebook sign-in and Discord linking remain missing. Any integration must preserve first-party sessions. | `Modal/ProfileModal.tsx`, `Modal/LoginModal.tsx`, `Discord/Discord.tsx`, `server/server.ts` |

## Watching together

| Status | Difference | Reference source |
| --- | --- | --- |
| Partial | Current members can suggest queue links for owner approval. The owner still controls the queue and source. Owners can enable current-source playback controls for members under [ADR 0081](decisions/0081-room-playback-permissions.md). Runtime verification remains pending. Watch's lock pauses new joins and invitations. | [Room queue suggestions](decisions/0079-room-queue-suggestions.md), `Settings/SettingsModal.tsx`, `server/room.ts`. Compare `room-access-panel.tsx`, `playback-player-view.tsx` |
| Partial | Watch accepts individual YouTube links. [Pasted URL-list import](decisions/0101-pasted-queue-import.md), [playlist browsing](decisions/0102-youtube-playlist-browsing.md) and [keyword search](decisions/0103-youtube-keyword-search.md) are in Web and desktop source. Web also supports user-selected HTTPS text lists for preview. Sample media choices remain open. TMDB discovery covers a different catalog. | `ComboBox/ComboBox.tsx`, `SearchComponent/SearchComponent.tsx`, `src/utils/examples.ts`, `server/server.ts` (`/youtubePlaylist`) |
| Partial | Web room and invited-guest players support `.mpd` through [Shaka Player](decisions/0126-web-dash-playback.md). Live synchronized playback and source compatibility remain unverified. Android includes Media3 DASH support. Desktop DASH remains open. | `App/App.tsx` (`isDash`). Compare `use-dash-media-source.ts` |
| Partial | WebTorrent magnet playback and a searchable, paginated multi-file picker are in Web source. Owners can set a file index for the room. Optional stream-provider lookup remains open. Live peer playback remains unverified. | `App/App.tsx`, `SearchComponent/SearchComponent.tsx`, `Modal/MultiStreamModal.tsx` |
| Partial | Watch synchronizes playback against the room clock. Web and desktop now have a [local catch-up control](decisions/0098-local-playback-catch-up.md). Web supports opt-in individual playheads and a median group position. Redis shares reports across API replicas when configured. Native controls and live multi-replica verification remain open. | `VideoChat/VideoChat.tsx` (`tsMap`), `Controls/Controls.tsx`, `App/App.tsx` (`getLeaderTime`) |
| Partial | Local captions, saved subtitle tracks for shared uploads and [local subtitle URL loading](decisions/0104-local-subtitle-urls.md) exist. Room queue subtitle upload and selection are in Web and desktop source for supported URL items. OpenSubtitles search and explicit single-part import are available in Web source for private library assets and room queue items under ADR 0164. Provider configuration and live imports remain unverified. | `Modal/SubtitleModal.tsx`, `server/server.ts`. Compare `subtitle-controls.tsx`, `shared-subtitle-selector.tsx` |
| Partial | Watch supports matched files, LiveKit host streaming, screen sharing, direct peer byte ranges and a bounded HLS relay. Local-file conversion exposes audio-track selection on each device, and the owner's selection is used for a new HLS publication. Newly processed uploads preserve up to four source audio streams under ADR 0163. | `Modal/FileShareModal.tsx`, `Modal/ScreenShareModal.tsx`, `src/utils/clientTranscode.ts`, `src/utils/p2pRangeShare.ts`, `src/utils/hlsPublisher.ts` |
| Partial | Watch has a shared-browser panel and controller handoff, enabled for authenticated room members on the staging VPS. Web navigation input and local audio mute are implemented in source under [ADR 0082](decisions/0082-shared-browser-navigation-and-hardening.md). The supervisor supports an operator-selected screen preset; the staging VPS uses `1280x720@30` with one worker and two CPUs. The session starter can select the supported low-bandwidth display preset or the server default. Region selection remains open. Keep production/general access gated per [ADR 0074](decisions/0074-isolated-shared-browser.md) and [ADR 0075](decisions/0075-shared-browser-supervisor-egress.md). | `Modal/VBrowserModal.tsx`, `App/App.tsx`. Compare `shared-browser-panel.tsx` |

## Chat, moderation and help

| Status | Difference | Reference source |
| --- | --- | --- |
| Partial | Watch supports author edits and deletion, member removal and bans. Owners can disable chat or delete messages under [ADR 0083](decisions/0083-room-chat-moderation.md). Web and desktop source also support owner-confirmed clearing by author or for the entire chat. | `Settings/SettingsModal.tsx`, `UserMenu/UserMenu.tsx`, `server/room.ts` |
| Partial | Web shows optional playback times and interleaves bounded playback and queue events with chat. Web queue items include source previews and owner actions, and YouTube search and playlist imports provide selectable results. Live interaction remains unverified. | `Chat/Chat.tsx`, `ChatVideoCard/ChatVideoCard.tsx` |
| Partial | [Background room chat sound](decisions/0099-background-room-chat-sound.md) is opt-in on Web and desktop. [HTTPS chat links](decisions/0105-chat-https-links.md) are in Web and desktop source. Web room chat offers searchable and pasted emoji reactions under [ADR 0293](decisions/0293-extended-room-reactions.md). Older clients show six choices. Web room and direct chat offer click-to-load previews for direct image links. Automatic remote previews remain excluded. | `Chat/Chat.tsx`, `Settings/SettingsModal.tsx`. Compare `packages/contracts/room-reactions.ts` |
| Partial | [Help and connection diagnostics](decisions/0100-help-and-connection-diagnostics.md) are in Web and desktop source. The restricted API provides per-instance statistics and Redis-backed cluster aggregation under ADR 0161. The Web page at /admin/http-metrics presents both scopes under ADR 0165. Live authorization and Redis behavior remain unverified. Operational data access stays restricted. | `src/index.tsx`, `Pages/Pages.tsx`, `Debug/Debug.tsx`, `server/server.ts` |

## Deliberate exclusions

The reference also has subscription checkout, billing management, paid capacity and browser tiers, subscriber badges, colored names and a paid Discord role. ADR 0002 excludes paid gates. Firebase session handling, browser-stored credentials, the reference VM permission model and provider-specific infrastructure are implementation choices to leave behind. The inventory grants no additional playback rights or permission to bypass provider controls.
