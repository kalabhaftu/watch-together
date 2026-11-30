# ADR 0003: Native API transport for the Tauri client

Date: 2026-11-30
Status: accepted.

## Context

The Tauri client has a separate React/Vite frontend and Rust host. Its production WebView origin differs from the API origin, and browser cookie behavior can vary across platforms. Sending API session cookies through browser JavaScript would also make those credentials available to the UI runtime.

## Decision

- Route desktop account and room requests through narrow Tauri commands that call the shared NestJS API from Rust. Do not depend on Next.js server routes or enable broad API CORS for the desktop client.
- Keep the API URL limited to a validated origin. Require HTTPS outside debug localhost development, disable redirects, bound request/response sizes and request timeouts, and do not expose an arbitrary native HTTP proxy to the UI.
- Keep the API's HttpOnly session cookie in an in-memory Rust cookie jar. Do not return cookie headers or session credentials to React and do not store them in browser localStorage. The initial desktop implementation asks the user to sign in again after restarting the app; secure OS credential persistence is a later decision.
- Continue to enforce room membership and owner permissions in the API. Tauri commands and client checks do not grant server access.
- Media URLs remain user-controlled shared state; the API and Tauri transport never fetch or relay media.

## Consequences

This boundary avoids WebView CORS and cross-site cookie behavior while keeping the desktop UI independent from the web server. The native client needs a pinned Rust HTTP dependency and its own lockfile. The current API remains the authority for session and room permissions. Native builds and cookie behavior still require platform validation before release.
