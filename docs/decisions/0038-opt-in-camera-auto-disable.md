# ADR 0038: Opt-in camera shutoff on a very poor estimate

Date: 2026-12-03
Status: accepted; Web and Tauri use the shared policy in source, browser and WebView behavior remain unverified.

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

## Shared Web/Tauri implementation status

The threshold and predicate now live in the framework-neutral `packages/contracts/camera-auto-disable.ts` module consumed by Web and Tauri. Tauri exposes the same off-by-default, room-session-only control: only a supported very-poor estimate sustained for 15 seconds can turn off an already-active camera; it never turns the camera back on, and its copy describes the download estimate as only a rough upload proxy. Strict targeted TypeScript checking passed for the shared contract and affected Desktop module graph using cached Web React/LiveKit types; the full Web typecheck passed. Full Desktop build and Windows WebView2/LiveKit behavior remain unverified.
