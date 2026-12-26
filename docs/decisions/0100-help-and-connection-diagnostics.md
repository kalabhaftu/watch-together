# 0100 Help and connection diagnostics

## Decision

The Web exposes public `/help` and `/connection` pages. Help explains guest access, invitations, playback, room permissions and feature availability using the existing product behavior. Connection diagnostics reuse the public status endpoint and browser network estimates. They distinguish a responding service with limited readiness from an unreachable service and provide a manual refresh.

Network estimates are approximate. They do not measure room media quality or upload speed. The pages do not expose provider credentials or administrative data.

Desktop exposes equivalent help and connection diagnostics in account settings, using the existing native API health command and WebView network estimates.

## Limits

Interactive rendering, native behavior and browser network APIs remain unverified. The redesigned Web navigation still needs a Help entry. The help and connection pages link to each other in the meantime.
