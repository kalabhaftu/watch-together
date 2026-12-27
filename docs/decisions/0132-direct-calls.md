# Direct voice and video calls

## Decision

Direct calls are available to two currently eligible friends in an existing direct conversation. The API checks both accounts, friendship and blocks before actions and token issuance. A participant can have one unexpired open call. A call rings for 45 seconds and an accepted call expires after four hours.

LiveKit grants last 120 seconds and permit microphone and, for video calls, camera publication. Tokens are never persisted in the database or exported. Blocking or unfriending ends open calls in the same transaction. Maintenance rechecks authorization and retries provider room deletion through the token grace period. Previously issued provider tokens cannot be revoked instantly.

## API and client integration

- GET /direct-calls/open returns the current user's open calls for incoming-call polling.
- GET and POST /direct-calls/conversations/:id/call read or start a call. Start takes a requestId UUID and kind of audio or video.
- GET /direct-calls/:id reads an authorized call. POST /direct-calls/:id/accept, decline or end changes its state.
- POST /direct-calls/:id/token returns a short-lived media grant for an active call.
- The shared contract and validators are in packages/contracts/direct-calls.ts.
- Notification list and read-all requests accept includeCalls=1. Legacy clients omit it and do not receive missed-call records or counts. Missed calls use the direct-message notification preference and generic push delivery.

## Web integration

Mount useDirectCalls once for the signed-in account. Its controller starts, accepts, declines, ends and joins calls, and controls the microphone and camera. Render remote tracks from the media session room and use startAudio from a user gesture if playback is blocked. The hook listens for authenticated call-change events and polls every 15 seconds while connected or every 5 seconds when disconnected. It refreshes on reconnect and when the tab becomes visible. Rejoining enables audio only. The hook closes its event stream and stops polling on sign-out or unmount. Incoming calls do not currently send a ringing push to closed tabs.

The notification feed and unread count opt in to missed calls. A global call panel presents incoming and active calls, and direct threads provide call actions. The v7 export proxy is available at /api/account-export/v7 and its validator is readAccountExportV7.

## Verification and limits

Web transport is available under apps/web/src/lib/direct-calls. The media adapter connects only after an explicit call action and enables capture only on a device command. The Web v7 export proxy validates the new format. The Web download client reads and validates the bounded v7 response before creating a file. API v7 exports include participant call records and missed-call notifications without media tokens.

Migration 0082 is required before running the API. API typecheck, build and Drizzle consistency checks passed. LiveKit, PostgreSQL concurrency, browser behavior and multi-instance operation remain unverified. Web, desktop and Android call interfaces are in source. Web and desktop share a call-state controller, with platform-specific transports and media adapters. Desktop polls without a native call-event relay. Live client verification remains open. Closed tabs do not receive ringing pushes. Account export versions 2 through 6 omit missed-call records. Version 7 includes them and the caller or callee records.
