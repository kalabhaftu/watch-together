# First-party HLS audio-only playback

Web offers a manual Audio only choice for private library and room-media HLS VOD when HLS.js exposes a separate audio rendition from our own same-origin master. The player reloads that audio playlist and restores the local position, playback rate and paused state. Switching back reloads the master. A failed or stalled audio switch attempts to return to the master.

The processor now separates even a single audio stream into an AAC rendition. Migration 0091 allows one to four stored audio tracks. Deploy the processor, API, workers and clients together after reviewing the migration. Existing single-track assets need reprocessing to expose a separate rendition.

This extends [ADR 0036](0036-hls-audio-only-playback-switch.md) for first-party VOD only. External manifests, live streams and native HLS remain browser-managed. Automatic fallback based on network estimates and account-wide audio-only defaults remain open. Desktop and Android support require their own adapters. Browser playback, seeking, room synchronization and audio output remain unverified.
