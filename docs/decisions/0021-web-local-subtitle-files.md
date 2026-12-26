# ADR 0021: Local subtitle files in the web player

## Decision

The web player accepts user-selected SRT and VTT files for the currently loaded local video. It validates the file format and cue timing, converts SRT timestamps to WebVTT in the browser, and attaches a temporary object URL as a native video text track. Files are capped at 5 MiB. Subtitle visibility, text size, and contrast are saved in browser storage as device preferences and are not synchronized to the room. Files, tracks, and URLs are never saved in that storage. When storage is unavailable, preferences remain in memory.

Changing the room's current media item removes the selected track. The browser revokes its object URL when the track is replaced or the player unmounts. Local tracks stay on the device. Owners may separately upload an explicit, bounded WebVTT sidecar for a private library asset; those saved tracks follow [ADR 0058](0058-shared-media-subtitles.md) and are served only to authorized room members.

## Consequences

- Viewers can use separate subtitle files without changing shared playback state or sending subtitle data to the server.
- SRT conversion supports local files; remote subtitle URLs and desktop/Android saved-sidecar UI are not included in this slice.
- Browser codec/text-track support and accessibility behavior need runtime verification.
