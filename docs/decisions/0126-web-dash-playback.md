# Web DASH playback

Track controls use the current player’s video and audio tracks. Manual video selection disables adaptive bitrate selection until Automatic is chosen. Track identifiers are scoped to the loaded player and resolved again before selection. Live switching remains unverified.

Web room and invited-guest players recognize HTTP and HTTPS URLs whose path ends in `.mpd`. They load Shaka Player only when needed and release it when the source changes or the player unmounts. DASH URLs do not fall back to an iframe. Existing direct media and HLS paths remain available.

The Web dependency is pinned to Shaka Player 4.16.19 with its registry integrity recorded in the lockfile. No DRM license configuration is provided. Playback depends on browser codec support and the source allowing cross-origin access to manifests and segments. Live synchronized DASH playback and source compatibility remain unverified. The private media library currently exposes original files and HLS only.
