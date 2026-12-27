# First-party HLS audio-only playback

Web offers a manual Audio only choice for private library and room-media HLS VOD when HLS.js exposes a separate audio rendition from our own same-origin master. The player reloads that audio playlist and restores the local position, playback rate and paused state. Switching back reloads the master. A failed or stalled audio switch attempts to return to the master.

The processor now separates even a single audio stream into an AAC rendition. Migration 0091 allows one to four stored audio tracks. Deploy the processor, API, workers and clients together after reviewing the migration. Existing single-track assets need reprocessing to expose a separate rendition.

This extends [ADR 0036](0036-hls-audio-only-playback-switch.md) for first-party VOD only. Android switches to a validated separate Watch audio playlist from the Media3 HLS manifest. It preserves position, playback rate and paused state, supports track changes, and returns to the video master on failure. Network use remains unverified. External manifests, live streams and native HLS remain browser-managed. Automatic fallback based on network estimates and account-wide audio-only defaults remain open. See [ADR 0191](0191-desktop-hls-audio-only.md) for desktop. Browser and Android playback, seeking, room synchronization and audio output remain unverified.
