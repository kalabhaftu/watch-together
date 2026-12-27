# Neko remote media tracks

The pinned Neko SDK transport previously attached only the video event's first stream. The local patch now combines incoming audio and video tracks in a single playback stream, including events without an associated stream. Replaced tracks are removed, and events from an old peer are ignored after reconnection.

The patch preserves the existing relay-only ICE setting and clipboard restriction. Its SHA-256 is recorded in the workspace lockfile. The patch was applied to a clean copy of the pinned SDK and the resulting JavaScript syntax was checked.

Actual audio delivery, autoplay behavior and reconnection with the staging Neko worker remain unverified. The change does not establish that the worker is sending audio.
