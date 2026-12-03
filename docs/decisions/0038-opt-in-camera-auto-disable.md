# ADR 0038: Opt-in camera shutoff on a very poor estimate

Date: 2026-12-03
Status: accepted; web source is implemented, browser behavior remains unverified.

## Context

The master development prompt requires optional automatic webcam disabling in addition to automatic capture-quality reduction. Browser connection estimates are approximate downstream values, so they cannot prove upload capacity or camera performance. Camera access must remain user-controlled.

## Decision

- Add a room-session-only checkbox, off by default. Do not save it to the account or send it to the API.
- Only use an available browser connection estimate. Unsupported and checking estimates never trigger a shutoff; the control is unavailable when estimates are unsupported.
- Treat offline, `slow-2g`, `2g`, downlink at or below 0.15 Mbps, or estimated RTT at or above 2,000 ms as very poor. Require the estimate to remain very poor for 15 seconds; cancel the timer on recovery, an operation in progress, camera-off, opt-out, room change, or unmount.
- Shut down only an already-enabled camera through the existing serialized camera-off operation. Never turn it back on automatically.
- Explain that the browser's downlink estimate is only a rough proxy for upload capacity, and report when the camera was shut off or could not be shut off.

## Consequences and limits

This adds no dependency, API, account setting, or database migration. Web typecheck and production build pass. Estimate reliability, timeout behavior, camera-off timing, accessibility, and browser/LiveKit behavior still require runtime verification.
