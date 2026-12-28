# Web automatic audio fallback

Room and private-library players can opt into audio fallback for authorized first-party HLS playlists with a separate audio rendition. The player switches after a browser estimate remains at 2G or at most 0.5 Mb/s for 15 seconds. A supported estimate of recovery for 30 seconds restores account quality. Unknown estimates and application round-trip time do not trigger switching.

The choice is local to the player session and defaults off. Manual quality selection disables it. An unsuccessful audio switch returns to video and disables the fallback. Account-wide Audio only remains a separate preference. Native HLS, external sources, DASH and YouTube retain their existing behavior.

The estimate is approximate and may not reflect media throughput. Verify position, pause state, real bandwidth and recovery with live playback.
