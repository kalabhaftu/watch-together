# Shared-browser request ordering

**Timeout and Chromium verification:** Public HTTPS status requests took 23.6s and 12.2s on the Windows connection. The Web client now allows 45s. The staging Chromium smoke reached video with an audio track and acknowledged navigation input; audible output, the resulting page and filtering remain unverified.

**Staging status release, 2026-12-26:** Status reads now join membership and session in one database snapshot without locking the room. Mutations and credential issuance retain their locks. The API limits status requests to 120 per account per minute. Web keeps availability errors visible and distinguishes timeouts. The previous HTTPS failure remains unproven.

The latest cached staging UI check rendered the panel but showed Check again. No session was started and cleanup was confirmed. The precise status-request failure was not captured. Session start now uses `getRandomValues` for UUID generation on HTTP IP origins. This local change is not deployed and does not explain the HTTPS status failure.

## Decision

The Web shared-browser panel ignores status responses superseded by a newer refresh or session action. Start, stop and controller changes invalidate older reads and defer background refreshes until the action finishes. A manual refresh supersedes an in-flight background read. Join responses are discarded if the room or active session changed while the request was pending.

This prevents an older status response from hiding a newly started session or restoring a stopped one. A staging smoke confirmed start, signaling and stop. A headless attempt did not expose the join control within its timeout, so actual media, navigation, audible output and filtering remain unverified. The race was identified in source review and has not been established as the sole cause of the staging timeout.

The Web-only change was staged on 2026-12-26 as `/opt/watch-web-releases/shared-browser-sync-hW41gqHy`. The previous release remains at `/opt/watch-web-releases/shared-browser-9XFDDkXw`. Activation used a separate systemd drop-in and passed local Web readiness. The API and database were unchanged. Live browser verification is tracked in the staging handoff.
