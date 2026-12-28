# 0263 Shared browser viewport and startup

## Decision

Place browser controls below the remote display in the web room. Fit the entire
remote frame within the available space in theater and fullscreen modes, and
release the conversation grid track when chat is hidden. Keep pointer mapping
consistent with the contained video.

Allow the controller to choose DuckDuckGo or Google in the Watch address field.
The preference is local to the device and does not change the remote Chromium
omnibox. Public HTTP and HTTPS navigation still passes through the restricted
egress proxy. Private addresses, internal browser pages and nonstandard ports
remain restricted.

The worker already requests uBlock Origin Lite and SponsorBlock through managed
Chromium policy. Add a small local startup extension to close only the
SponsorBlock installation help page. Keep the managed extension policy and
network restrictions in place. SponsorBlock opens its help page on installation
according to its [background source](https://github.com/ajayyy/SponsorBlock/blob/master/src/background.ts).

## Verification and limits

The VPS later reproduced startup failures with the unpacked helper enabled.
Removing the helper and restoring the original managed policy allowed Chromium
to install uBlock Origin Lite and SponsorBlock. A public staging smoke passed
session start, WebSocket signaling and cleanup with the extension gate intact.
The viewport and search decisions remain in effect. SponsorBlock's first-run tab
behavior, media and effective filtering still require browser verification.

Web and supervisor TypeScript checks cover the source changes. Representative
local layouts were inspected with a simulated video frame. The pinned Neko
worker image was unavailable locally, so actual extension installation, startup
tab behavior, remote video fitting and external-site access still require a
running authorized worker. Site policies, extension filtering and network
restrictions can also affect access.
