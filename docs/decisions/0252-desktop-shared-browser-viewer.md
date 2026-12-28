# Desktop shared-browser viewer

The desktop viewer shares the Neko media and input adapter with Web. The Tauri process requests a short-lived gateway grant through the authenticated API, validates the scoped HttpOnly cookie and proxies only identity and WebSocket traffic on an ephemeral loopback listener. A random capability path, exact host and WebView origin checks, bounded requests and cancellation limit the bridge. The gateway cookie never reaches JavaScript. Logout, account deletion, API changes, closing the viewer and grant expiry revoke the bridge.

Set `SHARED_BROWSER_GATEWAY_PUBLIC_ORIGIN` in the API environment to the same canonical HTTPS origin used by the gateway. The API announces it on the authenticated grant response. Desktop refuses to connect without a valid origin. The API and public gateway may have different origins.

Desktop and Web production builds, API build and offline Cargo check passed. Windows WebView networking, TURN relay media, audio, input and live cleanup remain unverified. No deployment was performed.
