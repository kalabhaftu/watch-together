# ADR 0025: Synchronized playback of local video files

Date: 2026-12-02
Status: accepted; web/API/Tauri source is implemented, browser, Tauri, and PostgreSQL runtime verification remain.

## Context

The product needs a local-copy watch mode for media that participants already have. The room must synchronize playback without becoming a file transfer service. The existing URL playback flow also needs to stay explicit about loading media on each device, and local video must not accidentally enter URL-based watch history or the remote URL queue.

## Decision

- Represent the playback source in `packages/contracts/room-playback.ts` as a tagged URL or local-file source. Keep URL queue items URL-only for this slice.
- An owner explicitly selects a local file and shares a title plus a sampled fingerprint. Web and Tauri use the same browser-compatible helper to read at most 512 KiB of video sample bytes: it reads a complete smaller file, and samples the first, middle, and last 128 KiB for larger files. A small version/size prefix is added before SHA-256 hashing.
- Each viewer, including the owner, explicitly selects a local copy. Create a browser/WebView object URL only after its sampled fingerprint matches the room source. Revoke it when the selection/source changes or the player unmounts.
- Send only the tagged fingerprint and user-entered room title to the API. Do not send file bytes, file names, local paths, MIME type, or object URLs. Playback controls continue through owner-authorized, revision-checked snapshots and the existing room event stream.
- Store `source_kind`, nullable `source_url`, and nullable sampled fingerprint on the room playback snapshot. A database constraint requires the URL fields for URL sources and the fingerprint for local-file sources. Existing rows migrate as URL sources. Migration 0028 is applied to the isolated verification database.
- Exclude local files from URL-based watch history. Local sources are not queue entries and queue advancement remains URL-only.
- Tauri has source for local-file matching/playback, subtitles, volume, and the shared timeline; URL watch-history recording remains URL-only. Desktop UI/native compilation and runtime are unverified. Android local-file playback is pending.

## Consequences and limits

Sampling keeps client memory and hash work bounded for large files. It detects many mismatched copies but is not proof that two entire files are identical; distinct videos with the same size and matching sampled regions can collide. The stable digest is visible to authorized room members and can identify a known file, so local sharing remains explicit. Browser/WebView codec support, object URL cleanup, matching behavior, synchronization drift, Tauri UI/native compilation, and PostgreSQL constraints still need runtime verification. No tests were run for this slice.

## Room title display

The web file picker defaults the room title to the selected filename. The host can edit or clear it before sharing or queueing. This title is visible to room members so they can choose a matching copy. The file path and video bytes remain on the selecting device. The fingerprint still determines whether a local file matches. The player offers a direct action to choose the matching file.

## Filename metadata follow-up

The room may now share an optional validated filename separately from the editable title. This supersedes the earlier restriction on filenames and the URL-only queue restriction for local-file references. File bytes, paths, MIME types and object URLs remain on the device. Migration 0083 adds nullable filename columns to playback and queue entries. Older sources without a filename fall back to the room title. Update clients with strict source validation alongside the API.
