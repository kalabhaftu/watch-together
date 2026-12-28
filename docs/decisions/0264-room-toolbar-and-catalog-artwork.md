# 0264 Room toolbar and catalog artwork

## Decision

Reserve a separate top-row column for fullscreen and conversation controls.
Call controls and stage tabs can wrap within the remaining space. At narrower
toolbar widths, stage tabs use their icons with accessible labels and tooltips.

Convert the 20 large catalog illustrations to WebP at quality 90, with 480px
and 1200px widths. Web and desktop use responsive image sources and lazy,
asynchronous decoding. Existing compact brand assets remain unchanged.

## Verification

Web and desktop TypeScript checks passed. Representative toolbar widths were
reviewed in a local Chromium layout fixture, and a resized illustration was
visually compared with its source. The 20 original illustrations totaled
25.3 MB per client. Both WebP sizes total 1.85 MB per client. Live room layout
and network loading should be checked manually in the deployed client.
