# ADR 0056: Private profile photos in Web social surfaces

## Status

Accepted for the Web/API first slice. Browser, filesystem, PostgreSQL, and block-change behavior remain runtime-unverified.

## Context

Account profiles and social surfaces currently use initials. Profile photos should appear beside the same signed-in identity summaries without adding photo URLs or storage keys to existing room, friend, and message DTOs. Files must stay outside the public web root, and block or account deletion must revoke access.

## Decision

- Let a signed-in account explicitly choose, preview, save, replace, or remove a profile photo in account settings. The Web client decodes only selected JPEG, PNG, or WebP raster images and normalizes them to a centered square PNG no larger than 512×512 pixels. The API independently checks PNG chunk ordering and CRCs, IHDR fields, dimensions, a 512 KiB byte limit, and a strict ancillary-chunk allowlist; it rejects image animation, metadata-bearing chunks, and unknown chunks, and does not trust client MIME or dimensions.
- Store each image under a generated key in the account's private `MEDIA_STORAGE_PATH/<owner UUID>/profile-photos/` directory. Persist only the generated key and validated metadata. Never expose a static path or the storage key.
- Serve `GET /profile-photos/:userId` only to an authenticated account. Return 404 when the target is absent, tombstoned, has no photo, or is blocked in either direction. Any signed-in, unblocked account may view the photo, matching the identity visibility used by current friend, room, and message surfaces. Return `private, no-store` and `nosniff` so a block change takes effect on the next request.
- Serialize photo pointer changes with the active account row. Stage replacement files before the database transaction, clean them on rollback, remove superseded files after commit, and reconcile stale unreferenced files for active accounts. Account deletion clears the photo pointer in its tombstone transaction; existing owner-directory cleanup removes the private file and retries for tombstoned accounts.
- Keep the shared TypeScript user DTOs unchanged. A focused Web `ProfileAvatar` requests the authenticated image and falls back to the current initials presentation. Tauri and Android photo presentation remain later client work.

## Consequences and limits

The first release uses the existing persistent API volume and adds no image-processing dependency. Canvas normalization removes source metadata, but is not a server-side re-encode; the API accepts only bounded PNG bytes with validated structure and rejects metadata-bearing ancillary chunks. Photos are visible to every signed-in, unblocked account that knows a target user ID. The endpoint rechecks blocks on each request and does not use a public cache. Tauri account settings and identity/sidebar, friend/search/request avatars, conversation and blocked-account lists, the active direct-message header, live voice participants, visible room members, and visible room messages use bounded Rust commands and the in-memory API cookie jar; avatar requests are viewport-lazy, and the API performs authorization and bilateral block checks for every target. CDN delivery, image moderation, avatar visibility settings, Android rendering, and runtime verification remain open.
