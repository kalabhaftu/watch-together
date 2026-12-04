# ADR 0057: Room-scoped playback for private media

## Status

Accepted for the initial Web/API sharing slice. Database and browser playback remain unverified.

## Context

The private media library stores original uploads under the owner's private filesystem directory. Owners need an explicit way to share browser-playable uploads with a room while keeping account ownership and room membership boundaries intact. Existing room queue items already carry an HTTP(S) source URL consumed by Web and desktop clients.

## Decision

- Let the current room owner add one of their active MP4/WebM library assets to the room queue. This first slice does not allow members to share assets owned by another account.
- Keep the existing queue item response shape. Use a same-origin Web playback URL so the browser can send its session cookie through the Next.js proxy.
- Store an explicit share relation between the room, queue item, and private asset. Queue item removal deletes that relation; asset/account deletion removes the authorization relation while preserving the room queue history row.
- On every stream request, require an active session, current membership in the addressed room, an active room-share relation for that asset, and an active asset owner. Resolve the owner's generated storage path only in the API; never expose storage keys or public file URLs.
- Stream the original file through the API and Web proxy with the existing single-range, `If-Range`, ETag, and private no-store behavior. Only MP4/WebM filenames are eligible; this does not establish that a browser supports the file's internal codec.
- Prevent generic queue URL submission from creating a URL that impersonates the reserved room-media playback path.
- Keep the queue URL readable by the existing Tauri queue parser. Native media playback is not supported by this slice because the WebView `<video>` element cannot use the Rust HTTP client's private cookie jar; add a dedicated native media transport before claiming desktop playback.

## Consequences and limits

The feature reuses the single-process persistent media volume and adds no public storage bucket or third-party media service. Queue history can outlive a removed asset, but its stream authorization cannot. The Web proxy carries the stream body, so default Vercel Functions response-size limits make them unsuitable for large video playback; use a host that supports streaming bodies or a later dedicated stream gateway/object-storage adapter. PostgreSQL concurrency and foreign-key behavior, browser range playback and codec support remain unverified. Flutter and Tauri authenticated media playback are future work.
