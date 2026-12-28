# 0265 Adaptive room toolbar labels

## Decision

Retain stage names on desktop. The toolbar uses full names at wider widths,
shortens Call media and Virtual browser when an active call reduces space,
and uses icons with accessible names and tooltips on narrow phones. Idle
desktop rooms retain full labels at widths where they fit.

The fullscreen action keeps its reserved column. This refines the compact
toolbar behavior described in [ADR 0264](0264-room-toolbar-and-catalog-artwork.md).

## Verification

The Windows display reports 1536 by 864. Web TypeScript passed. Representative
1194px, 950px and narrow toolbar layouts were reviewed in a local Chromium
fixture. Check the live room with the browser zoom and call controls in use.
