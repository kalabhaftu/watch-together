# Account audio-only playback preference

The account Data Saver setting includes `audio-only`. Migration 0097 adds the PostgreSQL enum value. Web, desktop and Android consume the setting and use the existing first-party HLS audio playlist switching paths when available. Per-player choices override the account default. Failed audio switches return to video without repeatedly retrying the same stream.

Audio-only is limited to authorized separate Watch audio playlists. Other adaptive video sources target the lowest configured quality where supported. Native playback and external sources may remain browser- or provider-managed. Calls, camera and screen sharing retain their own controls.

The previous browser-local Web preference is superseded and is not automatically copied into the account. Users can select Audio only in account settings. Roll out the migration and updated clients together because older strict clients may reject the new enum value in settings or exports.

API build, typecheck and migration consistency, Web typecheck/build/asset budgets, desktop TypeScript and offline Cargo checks, and Android debug assembly passed. No live migration or playback verification was performed. Verify audio output, position, fallback and network use on each platform.
