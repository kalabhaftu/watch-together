# Room media, activities and playback permissions

## Decision

Web and desktop expose a searchable media catalog. Streaming entries open the provider’s official site and guide the user through explicit screen sharing. Web requests a browser popup where supported and offers a link if it is blocked. Desktop opens the official site using the existing external-link integration. Service accounts, capture permissions, audio availability and DRM restrictions remain the provider’s and platform’s responsibility.

Room activities use a server-owned session and revision-checked commands. The catalog includes chess, table games, card games, word and drawing games, original party and arcade games, a shared piano, whiteboard and shared links. The arcade games use turn-based controls. Shared links open in the user’s browser and do not synchronize the contents of external pages. A separate shared-browser stage exists on Web; desktop has no shared-browser stage.

The room owner can enable play, pause, seek and speed changes for members and invited guests. The API checks room membership or the active guest invitation on each write. Source, queue, repeat and stream management remain owner-only. Guest playback is limited to supported public HTTPS sources. Each user can choose Watch-only, hybrid or YouTube-only controls. YouTube’s IFrame API supplies playback events; provider restrictions and browser autoplay rules still apply.

Home and room tours can be skipped and replayed from settings. Completion is stored on the device for the current account. Web invitation links open the same redemption flow as a pasted invitation. Desktop supports pasting links; an HTTPS link opened from outside the app opens Web.

## Verification and limits

On Web, selecting an activity or streaming guide closes the catalog and opens the content in the room stage. The video stays mounted when switching views, and activity polling pauses while hidden.

The Web follow-up uses nonmodal, target-anchored tours and displays the supplied browser tab-sharing clip after the provider opens. The catalog uses category and service artwork, and activity loading reports unavailable services separately from empty sessions. On the local development database, committed migrations through 0074 were applied after a backup. The existing API process on 3401 could not be stopped due to Windows permissions and must be restarted to load current routes. Live interaction remains unverified.

The Web, API and desktop TypeScript checks, Web and desktop production builds, API build, Drizzle consistency check and offline locked desktop Cargo check passed. The desktop build reported a chunk-size warning. Migration 0069 adds room activity storage and 0070 adds the YouTube control preference. Apply migrations to the intended database before using these features.

Live multiplayer, browser and native rendering, audio playback, invite redemption, provider controls and screen-sharing behavior remain unverified. Game rules are simplified original implementations. Native YouTube seeking is inferred from timeline changes and can be affected by background throttling. Android has not been extended for this milestone. No DRM or platform permission bypass is implemented.
