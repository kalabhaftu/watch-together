# Watch Desktop

Independent Windows-first Tauri 2 client. It has its own React/Vite UI and Rust host; it does not open or depend on the Next.js web server. The current screen is an honest foundation view with a real native-runtime command. Accounts, rooms, playback, networking and desktop permissions are not connected yet.

## Package status

Versions are pinned in `package.json` and `src-tauri/Cargo.toml`. No package install or Cargo dependency resolution has been run. The root pnpm workspace temporarily excludes `apps/desktop` so normal web/API commands do not resolve its packages; there is no lockfile importer or `Cargo.lock` yet, so this client is not build-verified. Rejoin it to the workspace and generate both lockfiles when registry bandwidth allows.

## Backend connection status

The desktop client does not make backend requests yet. The current API does not enable CORS, and a direct webview request from a packaged Tauri origin would be blocked. Do not display a connected or ready state based on a webview `fetch`. A real connection check needs either a native HTTP client with an explicit URL scope and resolved lockfiles, or an API CORS policy that permits the intended desktop origins. This is deferred until dependency downloads or the API policy can be handled deliberately.

## Windows prerequisites

- Node.js 24 or newer and pnpm 11.25.0 from the repository root.
- Rust stable and the Windows C++ build tools required by Tauri.
- WebView2 Runtime.

After rejoining the desktop package to the workspace and updating the lockfile, run from the repository root in separate PowerShell terminals:

```powershell
pnpm --filter @watch/desktop dev
pnpm --filter @watch/desktop tauri dev
```

The first command serves the UI at `127.0.0.1:1420`. The second starts the local Tauri app and its Rust host. These commands have not been run; the native build is unverified.
