# Desktop first-party HLS audio-only playback

The desktop room and private library players offer Audio only when HLS.js exposes a separate audio playlist from the authorized native private HLS master. External streams and native WebView HLS do not receive this option.

The player switches to the selected audio playlist and preserves the local position, playback rate and paused state. Returning to video reloads the master and restores the selected audio track when available. Fatal errors or a stalled audio switch attempt to restore video. The clock-preserving switcher is shared with Web.

Desktop and Web TypeScript checks passed. Native WebView audio output, seeking, synchronization, recovery and actual network savings remain unverified.
