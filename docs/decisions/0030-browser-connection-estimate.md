# ADR 0030: Browser connection estimate

Date: 2026-12-02
Status: accepted.

## Context

The low-bandwidth requirements call for useful network feedback. Browser network estimates are not supported consistently and do not equal actual media throughput, so they must not be presented as guaranteed bandwidth. Any quality change based on them must stay inside an adaptive mode and provide a clear manual override.

## Decision

- In the web room voice panel, read `navigator.connection` values only when available: `effectiveType`, estimated `downlink`, estimated `rtt`, and `saveData`.
- Tauri HLS.js playback may read the same values when its WebView exposes `navigator.connection`; an unsupported API leaves quality uncapped. Neither client sends estimates to the API or runs a network probe.
- Also display the browser's online/offline signal and an explicit unsupported state.
- Label all available values as browser estimates, update them from browser connection/online/offline events, and clean up listeners.
- Do not send the values to the API or run an active network probe.
- In web and Tauri HLS.js, cap only when the effective selection is adaptive or bounded (`auto`, `balanced`, `data-saver`, or `extreme`): 240p for `slow-2g`, `2g`, or estimated downlink at or below 0.5 Mbps; 480p for browser Data Saver, `3g`, or downlink below 1.5 Mbps. An account default set to High, explicit High, and fixed-rendition choices bypass the estimate. Native-HLS playback remains browser/WebView-managed.
- For web room camera capture, use a separate profile policy with a four-second settle delay and a visible Automatic/Data saver/Standard/High selector; manual profiles override automatic estimates (ADR 0032).

## Consequences

The panel can offer a lightweight hint without new services or permission prompts. HLS.js adaptive quality gets a conservative cap only when the web browser or desktop WebView exposes a slow-link signal, while manual quality choices remain available. Camera capture requests can also adapt from the estimate, with a manual override and no active network probe. The estimates and media behavior still need browser/Tauri verification; they are not throughput guarantees.
