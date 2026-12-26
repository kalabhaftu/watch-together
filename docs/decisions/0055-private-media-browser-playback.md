# ADR 0055: Owner-only browser playback for private media

## Status

Accepted and implemented in Web/API source. Browser codec compatibility, PostgreSQL authorization, and end-to-end range playback remain unverified.

## Context

The private media library stores original uploads outside the web root and already serves owner-authorized byte-range downloads. Owners need a way to play browser-supported uploads without making the asset public, weakening account ownership, or requiring a transcoding service.

## Decision

- Add a dedicated owner-authorized `GET /media-library/:id/playback` API route. It streams the original stored file inline and retains the existing single-range, ETag, `If-Range`, and no-store behavior.
- Permit inline playback only for `.mp4` and `.webm` filenames through the shared `browserPlaybackMediaType` contract. Upload validation checks container signatures, but this does not identify internal codecs; browser support can vary by file and device.
- Route browser requests through the authenticated same-origin Next.js proxy. The proxy forwards the session cookie and bounded `Range`/`If-Range` headers, applies private no-store and cookie-varying response headers, and bounds connection setup rather than terminating a long response body.
- The media-library page opens a separate player with native controls, inline mobile playback, metadata preloading, and no autoplay. Other accepted upload formats stay download-only.
- Keep playback personal to the owner. Do not expose the file to room members or add public URLs, transcoding, processing jobs, or room playback as part of this slice.

## Consequences and limits

The feature reuses the existing private local-filesystem storage and API host; the browser still depends on an authenticated session and the account's persistent storage host. Files are streamed as uploaded, so there is no rendition selection or codec conversion. A valid MP4/WebM container may still contain a codec unsupported by a particular browser. Shared room playback, media processing, and browser runtime verification remain open. Migration 0040 is applied to the isolated verification database; PostgreSQL and browser runtime behavior remain unverified.
