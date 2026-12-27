# Desktop room library sharing

## Decision

Desktop room owners can add their own MP4 or WebM library assets to a room queue through the existing authenticated endpoint. Native requests omit Origin. The API validates the browser origin when supplied and uses the configured public WEB_URL for native requests. The existing room ownership and asset ownership checks remain in force. Invalid public URL configuration fails closed.

The desktop validates the returned room and asset identifiers and refreshes the queue. An uncertain result asks the owner to inspect the queue before retrying.

## Verification

API and desktop TypeScript checks, API compilation, and offline Rust checking passed. Live native sharing and playback remain unverified.
