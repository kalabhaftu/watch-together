# Watch Desktop

Independent Windows-first Tauri 2 application with its own React/Vite UI and Rust host. It does not open or depend on the Next.js app.

## Implemented in source

- Set and check the shared API origin; releases require HTTPS, while localhost HTTP is allowed in development.
- Register, sign in, view the account, edit username/display name, and sign out.
- Change presence visibility from the account screen; when disabled, friends and room members receive offline status without a last-seen timestamp.
- List, create, and open private rooms; view members; create and copy invitations; join by token/link; leave as a member.
- Read, paginate and send plain-text chat for the selected room. New messages are recovered through a visible-only 15-second delta poll, capped at eight pages per refresh.
- Open direct conversations with mutual friends, page older history, send plain-text messages, and recover updates through a visible-only 20-second delta poll capped at three pages per refresh.
- Block friends from the friend picker or an open direct conversation, and manage blocked accounts from the messages sidebar. Blocking removes the friendship and pending requests, disables direct messages and pairwise room presence/chat, and leaves shared-room membership intact; unblocking does not restore relationships.
- Show the selected room's playback state honestly as not connected.

All backend calls go through named Tauri commands and Rust's native HTTP client. The React UI cannot select arbitrary paths or inspect session cookies. The API remains responsible for authentication and room permissions. Room and direct chats consume durable cursor history through validated commands; neither client view uses SSE yet. Direct messages are only available to mutual friends and are revoked when either account blocks the other. Playback is not connected in this client.

## Session and API origin

The HttpOnly API session cookie stays in a Rust cookie jar held in process memory. It is never returned to React or placed in browser storage. The initial client requires sign-in again after restarting the app or changing API origins; selecting the same origin preserves the current session. The API origin is selected again for each app run. No Next.js route or broad CORS exception is used.

## Package and build status

Versions are pinned in `package.json` and `src-tauri/Cargo.toml`. `apps/desktop` remains outside the root pnpm workspace, with no pnpm lockfile importer or `Cargo.lock`, so it is not build-verified. The direct Rust manifest is pinned, but offline lock generation currently stops at missing `psl-types` metadata pulled through reqwest's `cookie_store`; online registry resolution stalled. No Rust crates or desktop npm packages were installed for this slice.

`cargo fmt --check` and `cargo metadata --no-deps --offline` pass. These checks do not compile the client. Windows native prerequisites, a native build, packaged behavior, cookie handling on Windows, and accessibility remain unverified.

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

The first command serves the UI at `127.0.0.1:1420`; the second launches the local Tauri app. Neither command has been run.
