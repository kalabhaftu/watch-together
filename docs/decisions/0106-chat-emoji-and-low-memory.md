# Chat emoji and low-memory mode

## Decision

Provide a shared, searchable emoji list for Web and desktop room and direct-message composers. Preserve selection when inserting and retain existing message limits.

Web low-memory mode is a device-local preference. It reduces virtualized chat overscan and defers optional discovery artwork until requested. The setting contains no credentials and synchronizes between tabs when storage is available.

## Verification

Typechecks and production builds cover compilation. Interactive insertion, rendering and memory impact remain unverified.
