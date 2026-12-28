# Desktop room relay playback

Desktop recognizes room HLS relay paths from the shared playback contract and opens them through a native capability. The native bridge validates the room, relay and account identifiers, checks access with the API, and serves only bounded, named playlist and segment files. Every upstream read uses the current authenticated API session and the API checks room access and the active relay for viewers.

The capability is revoked when playback changes or closes. Relay capabilities cannot access private subtitle commands. Desktop can consume a relay published by another client. Desktop relay publishing is not included in this change.

TypeScript and Rust compilation checks cover the source integration. WebView media playback, cross-client relay playback and network interruption behavior remain unverified at runtime.
