# ADR 0030: Browser connection estimate

Date: 2026-12-02
Status: accepted.

## Context

The low-bandwidth requirements call for useful network feedback. Browser network estimates are not supported consistently and do not equal actual media throughput, so they must not be presented as guaranteed bandwidth or used to unexpectedly change media quality.

## Decision

- In the web room voice panel, read `navigator.connection` values only when available: `effectiveType`, estimated `downlink`, estimated `rtt`, and `saveData`.
- Also display the browser's online/offline signal and an explicit unsupported state.
- Label all available values as browser estimates, update them from browser connection/online/offline events, and clean up listeners.
- Do not send the values to the API, run an active network probe, or automatically change playback or camera quality. Manual and account quality preferences remain authoritative.

## Consequences

The panel can offer a lightweight hint without new services or permission prompts. Browser support and real-world usefulness still need verification. Network-aware quality reduction, adaptive camera changes, and audio-only fallback remain separate future work.
