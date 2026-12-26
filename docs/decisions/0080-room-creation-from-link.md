# ADR 0080 Room creation from a link

## Decision

The Web route `/create?video=...` opens an editable form. Navigation never creates a room. The user supplies a room name and confirms the video URL, with an optional queue title. Invalid or repeated query values require correction.

The existing room creation API accepts an optional `initialSource` containing `sourceUrl` and an optional `title`. It validates the external HTTPS source, creates the room and owner membership, appends the first queue item and records room creation in one transaction. The queue revision advances and playback remains idle. Local HTTP is restricted to loopback in development. Private room-media URLs and local file references are excluded.

Existing name-only creation continues to work. The Web proxy requires a same-origin write. The Discord command in the reference project remains unimplemented.

## Verification

API and Web production builds and TypeScript checks passed. Browser navigation, authentication return, database atomicity and live room playback require runtime verification. No migration is required.
