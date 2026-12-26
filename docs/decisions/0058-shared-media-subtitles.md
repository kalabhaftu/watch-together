# ADR 0058: Private subtitle sidecars for shared media

## Status

Accepted for the Web/API source slice. Migration 0044 is applied to the isolated verification database. API/Web typechecks and production builds, API build, Drizzle consistency, Rust formatting, and diff checks passed on 2026-12-05; no tests were run. PostgreSQL and browser text-track behavior remain unverified.

## Context

The Web room player already accepts local SRT and VTT files and keeps their contents on the device (ADR 0021). Room owners can now share an uploaded MP4/WebM with members through a private queue reference (ADR 0057), but an owner cannot attach a subtitle for other members to select.

## Decision

- Keep local subtitle selection unchanged. Persist a track only after the owner explicitly uploads it to a library asset.
- Convert selected SRT/VTT input to WebVTT in the browser. The API accepts only a bounded text-only WebVTT subset: at most 512 KiB per track, at most eight tracks per asset, one track per language, and no markup tags or WebVTT metadata blocks.
- Store subtitle text in a private database row tied to the library asset. Track metadata contains a generated ID, language, label, and byte size; the media asset stores the aggregate subtitle byte count. Include those bytes in the same 10 GiB per-account quota as uploads and in the Web library's storage meter.
- Let only the active media owner list, add, and remove tracks. The API checks active room membership, a live room queue share, and an active asset owner before returning room-visible track metadata or VTT text. Recheck these conditions on each request.
- Serve member tracks only through authenticated same-origin Web routes with private no-store and `nosniff` headers. A queue item never contains subtitle contents or track IDs, and subtitle enablement remains a viewer-local choice.
- Asset deletion or account deletion removes its private sidecars and share authorization while retaining the room queue history. Tauri and Android do not receive subtitle playback support in this slice; the desktop media asset parser only accepts the added quota byte field.

## Consequences and limits

The first implementation needs no media worker or package dependency. The text-only validation rejects some valid WebVTT features such as cue markup, style blocks, and region metadata. PostgreSQL quota/permission races, browser subtitle rendering and accessibility remain unverified. Default Vercel Functions are unsuitable for large video bodies; a host that supports streaming responses is required for media playback (ADR 0005, ADR 0057).
