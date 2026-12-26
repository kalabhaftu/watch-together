# 0093 Voice-triggered playback ducking

## Decision

Web and desktop offer an opt-in, device-local setting per room. While a remote participant speaks in a connected voice call, supported local video and YouTube playback use 25% of the user's selected volume. A 500 ms release delay avoids rapid changes between speech events. Disconnecting, pausing, changing sources or leaving restores the user's volume and mute intent.

The shared YouTube adapter tracks user intent separately from the attenuated provider volume. Host streams and third-party iframe playback are excluded because their audio is not controlled by these adapters.

## Verification

Typechecks and builds cover source compilation. Verify live voice activity, volume and mute changes, provider controls, source switching and restoration on Web and native desktop runtimes. Browser and WebView audio behavior remains unverified.
