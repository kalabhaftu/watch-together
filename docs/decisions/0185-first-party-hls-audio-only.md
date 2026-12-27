# First-party HLS audio-only playback

Web offers a manual Audio only choice for private library and room-media HLS VOD when HLS.js exposes a separate audio rendition from our own same-origin master. The player reloads that audio playlist and restores the local position, playback rate and paused state. Switching back reloads the master. A failed or stalled audio switch attempts to return to the master.

The processor now separates even a single audio stream into an AAC rendition. Migration 0091 allows one to four stored audio tracks. Deploy the processor, API, workers and clients together after reviewing the migration. Existing single-track assets need reprocessing to expose a separate rendition.

This extends [ADR 0036](0036-hls-audio-only-playback-switch.md) for first-party VOD only. Android offers Audio only for Watch HLS masters when Media3 detects audio and disables video-track selection locally. It restores video on failure. Media3's network savings depend on the stream layout and remain unverified. External manifests, live streams and native HLS remain browser-managed. Automatic fallback based on network estimates and account-wide audio-only defaults remain open. Desktop support requires its own adapter. Browser and Android playback, seeking, room synchronization and audio output remain unverified.
