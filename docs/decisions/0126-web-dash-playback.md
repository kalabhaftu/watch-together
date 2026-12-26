# Web DASH playback

Web room and invited-guest players recognize HTTP and HTTPS URLs whose path ends in `.mpd`. They load Shaka Player only when needed and release it when the source changes or the player unmounts. DASH URLs do not fall back to an iframe. Existing direct media and HLS paths remain available.

The Web dependency is pinned to Shaka Player 4.16.19 with its registry integrity recorded in the lockfile. No DRM license configuration is provided. Playback depends on browser codec support and the source allowing cross-origin access to manifests and segments. Live synchronized DASH playback and source compatibility remain unverified. The private media library currently exposes original files and HLS only.
