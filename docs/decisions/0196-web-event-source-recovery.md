# Web event stream recovery

Web room playback, room chat and direct messages retry EventSource connections that have entered the terminal CLOSED state. Native retries continue to handle CONNECTING. Terminal retries use exponential backoff with jitter, capped at 30 seconds. Closing a stream for visibility, access revocation or unmount cancels its retry.

The direct-message list and selected conversation refresh on connection to recover changes missed during an outage. Room streams already receive initial playback and queue snapshots or refresh message cursors on connection.

Web TypeScript checking passed. Live network failure, authentication expiry and recovery timing remain unverified.
