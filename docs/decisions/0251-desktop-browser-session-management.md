# Desktop shared-browser session management

The Tauri client can read room session status and let the room owner start, stop and assign control. Native requests use the existing authenticated transport. Responses are bounded and validated against the room and session. Start retries preserve the request ID and display choice.

Desktop offers the server default or the low-bandwidth preset. The panel explains that viewing and input require the Web room. It does not request or store gateway join credentials.

A secure desktop viewer still needs a transport for the gateway's HttpOnly cookie and exact-origin WebSocket handshake. No privileged remote webview is permitted. Desktop TypeScript, offline Cargo and diff checks passed. Live session management remains unverified.
