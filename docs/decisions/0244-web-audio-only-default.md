# Web audio-only default

A browser-local preference applies audio-only playback by default to Watch HLS sources with separately authorized audio playlists. It uses the existing source switcher to preserve position and paused state. A player quality choice can override the default for that source.

The preference is stored on the browser and applies across accounts using that browser. It is not an account setting and is not synchronized to other devices. Native HLS, external sources, DASH and YouTube retain their normal playback when a supported separate audio playlist is unavailable. A failed audio switch falls back to video.

Web typecheck, production build and asset budgets passed. Live playback, data savings and browser storage behavior remain unverified.
