# Desktop library subtitle management

## Decision

The desktop media library loads subtitle management on demand for eligible private videos. Users can convert bounded SRT or VTT files to the shared plain-text WebVTT format, save one track per language and confirm removal. The active private player reloads its available tracks after a change.

Native commands check the expected account, identifiers, input limits and response metadata. Subtitle mutations use the shared API origin policy, which rejects untrusted browser origins and cross-site Fetch Metadata while permitting authenticated native requests without an Origin.

## Verification

Desktop TypeScript, the Vite production build and offline locked Cargo checking passed. The new Rust module passed its formatting check. Repository-wide Rust formatting still reports pre-existing differences. Native upload, removal and playback refresh remain unverified.
