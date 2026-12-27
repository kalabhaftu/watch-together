# Desktop private HLS playback

Desktop library and room-shared private videos now probe the authorized HLS master and prefer it when available. A missing master leaves original-file playback available. A fatal HLS playback error returns to the original file.

The native private protocol accepts only the repository's HLS profile and file names. Each request checks the active account and uses the authenticated owner or room API route, which checks access again. Playlists are limited to 1 MiB and media files to 32 MiB. The protocol allows only known app origins when an Origin header is present, and responses are not cached. Closing or replacing the capability revokes subsequent requests.

The desktop TypeScript check, Vite production build and offline Cargo check passed. Native WebView playback, cross-origin protocol handling, seeking, alternate audio, fallback and access revocation remain unverified. Desktop audio-only mode is still open.
