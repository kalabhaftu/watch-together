# Watch Desktop

Independent Windows-first Tauri 2 application with its own React/Vite UI and Rust host. It does not open or depend on the Next.js app.

## Implemented in source

- Set and check the shared API origin; releases require HTTPS, while localhost HTTP is allowed in development.
- Register, sign in, view the account, edit username/display name, and sign out.
- Request a versioned account-data export through the authenticated Rust client; the UI validates the complete shared DTO before triggering a JSON download and warns that it includes private messages and source URLs. The native request is capped at 12 MiB and 65 seconds; WebView download/save behavior remains unverified.
- Delete the account from settings with the current password and exact `DELETE` confirmation. After the API succeeds, the app attempts to clear this account's room and direct-message outboxes; the native build/runtime and IndexedDB cleanup are not verified. If local cleanup fails, drafts may remain after app restart, but the server rejects deleted-account sends and deleted accounts cannot sign in again. Room ownership must be transferred first; shared conversation and room history remains.
- Use the shared account Data Saver preference as the default for HLS.js playback; choose local quality modes, fixed renditions, and alternate audio tracks when the manifest supports them. Adaptive and bounded modes also use the shared approximate WebView estimate cap when available; High and fixed renditions override it. Playback selections stay on this device.
- Change presence visibility and edit/clear a custom status from the account screen. Custom status text appears for friends in the picker and conversation list only while presence sharing is enabled; disabling it hides online, last-seen and custom-status values.
- List, create, and open private rooms; view members; create and copy invitations; join by token/link; leave as a member.
- Read, paginate and send plain-text chat for the selected room. Author-only edits and confirmed deletions show edit markers and stable tombstones; content-free room events and visible polling refresh loaded rows through authorized batches of up to 50 IDs. Search current room-visible messages through explicit shared-contract 20-result pages with older-page loading; results refresh after room messages, mutations, reconnects, and visible-only 30-second polling, and clear on room/account changes or unavailable access. New messages use a visible-only 15-second delta poll capped at eight pages per refresh; native build/runtime remain unverified.
- Keep room messages in account/room-scoped IndexedDB before the composer clears. The outbox holds up to 20 messages per room and 100 per account, sends a stable client UUID and expected-account ID for idempotent replay, retries automatically only while online and visible with exponential backoff for up to eight attempts, and shows pending state with explicit Retry/Remove controls; desktop runtime remains unverified.
- Open direct conversations with mutual friends, page older history, send plain-text messages, and recover updates through content-free account-level SSE wake-ups plus a visible-only 20-second delta poll capped at three pages per refresh. Author-only edit/delete controls show edited markers and tombstones. Conversation search provides newest-first pages and refreshes after conversation wake-ups and visible polling; desktop build/runtime remain unverified.
- Block friends from the friend picker or an open direct conversation, and manage blocked accounts from the messages sidebar. Blocking removes the friendship and pending requests, disables direct messages and pairwise room presence/chat, and leaves shared-room membership intact; unblocking does not restore relationships.
- Load a shared HTTPS media source on this device only after a user action; codec, source availability and provider permissions remain device-dependent.
- Play supported YouTube room URLs through an explicitly loaded privacy-enhanced official IFrame player. A dedicated Rust command checks the active source through the authenticated API session; room controls use the shared player lifecycle, and the YouTube player retains its native controls and branding. Watch History source is implemented; playback and history runtime behavior remain unverified. Desktop dependencies are installed, but the TypeScript no-emit check passes; packaged WebView behavior is also unverified. The API key is not configured locally (ADR 0073).
- Control shared playback and queue as the room owner; members can load media and control volume locally. The focused player supports Space/K to toggle owner playback, Left/Right to seek five seconds for owners, and F to toggle fullscreen for locally loaded media or a ready official YouTube embed; interactive controls are excluded. A capability-gated user action offers local Picture-in-Picture, and local drift correction continues against the latest known playback snapshot while the app is hidden if PiP remains active. Playback snapshots poll every 5 seconds while visible, and queue state refreshes every 15 seconds. Keyboard focus/accessibility, WebView PiP support, and desktop runtime remain unverified.
- Share a room watchlist: members can add links, the author or room owner can remove them, and the owner can add an item to the playback queue. Watchlist refreshes only while the app is visible; links never load automatically.
- Manage a private personal watchlist: list, add, remove, copy source URLs, and explicitly request that the system browser open a validated HTTP(S) link. The link is never loaded inside the desktop app automatically.

All backend calls go through named Tauri commands and Rust's native HTTP client. The React UI cannot select arbitrary paths or inspect session cookies. The API remains responsible for authentication and room permissions. Room chat consumes durable cursor history through validated commands and visible polling. Room search uses the shared TypeScript query/response contract and strict Rust validation for 20-result newest-first pages; active searches refresh on room events/reconnect and visible polling. Room sends use account/room-scoped IndexedDB and the API idempotency contract. Content-free edit/delete wake-ups refresh loaded rows through authorized ID reads, with visible recovery polling for missed events. Direct messages also receive content-free account-level SSE wake-ups for summary and selected-thread refresh, with visible polling as recovery. Authorized changed-message batches reconcile loaded rows on account wake-ups and visible polling recovery; each request contains at most 50 IDs. Direct messages are only available to mutual friends and are revoked when either account blocks the other. Playback and queue updates use visible-only polling rather than SSE. The API stores shared media URLs but never fetches them; each member explicitly loads a source on their device, and DRM or provider access controls are not bypassed.

## Session and API origin

The HttpOnly API session cookie stays in a Rust cookie jar held in process memory. It is never returned to React or placed in browser storage. The initial client requires sign-in again after restarting the app or changing API origins; selecting the same origin preserves the current session. The API origin is selected again for each app run. No Next.js route or broad CORS exception is used.

## Package and build status

Versions are pinned in `package.json` and `src-tauri/Cargo.toml`. `apps/desktop` remains outside the root pnpm workspace and has an independent `pnpm-lock.yaml`; `src-tauri/Cargo.lock` is present. `pnpm install --ignore-workspace --frozen-lockfile` completed without changing the lockfile. The desktop TypeScript no-emit check passes; `pnpm exec vite build` fails because `@rolldown/binding-win32-x64-msvc` is missing. Rust formatting and `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml --locked --offline` pass using the available crate cache. Windows native packaging and WebView playback remain unverified. HLS.js is pinned at 1.7.4.

`cargo fmt --check` and `cargo metadata --offline --locked --no-deps` pass. These checks do not compile the client. Windows native prerequisites, a native build, packaged behavior, cookie handling on Windows, Tauri WebView download behavior, and accessibility remain unverified.

## Windows prerequisites

- Node.js 24 or newer and pnpm 11.25.0 from the repository root.
- Rust 1.92 or newer and the Windows C++ build tools required by Tauri.
- WebView2 Runtime.

After dependency resolution and lockfiles are available, run these from separate PowerShell terminals at the repository root:

```powershell
pnpm --filter @watch/desktop dev
```

```powershell
pnpm --filter @watch/desktop tauri dev
```

The first command serves the UI at `127.0.0.1:3402`; the second launches the local Tauri app. The development API origin is `http://127.0.0.1:3401` in the ignored local `.env.local` file.
