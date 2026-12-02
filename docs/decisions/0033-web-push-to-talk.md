# ADR 0033: Web push-to-talk

Date: 2026-12-02
Status: accepted; web source is implemented, browser behavior remains unverified.

## Context

Room voice currently offers a normal microphone mute toggle. Some rooms benefit from keeping the microphone muted except while a participant is speaking. Press/release events can overlap asynchronous LiveKit mute operations, and the control must mute when focus or visibility is lost.

## Decision

- Keep the existing mute toggle as the default. Push-to-talk is an explicit, per-voice-session mode; switching into it mutes first. Switching out leaves the microphone muted, so speaking again requires an explicit unmute action.
- In push-to-talk mode, mouse and touch use press-to-speak and release-to-mute. Keyboard and assistive-technology click activation toggles speaking; the control announces how the microphone is currently behaving.
- Cancel active speaking on pointer cancellation/loss, pointer exit when capture is unavailable, focus loss, hidden document, voice reconnect, and component unmount.
- Serialize microphone changes and converge on the latest requested state so a quick press/release cannot leave an earlier unmute request as the final action.
- If mute fails, keep showing the microphone's actual state and report when it remains on. Do not claim mute succeeded based only on button release.
- Push-to-talk state remains in the web client and is not sent to the API. Desktop and Android implementations are separate future work.

## Consequences and limits

The feature uses the existing LiveKit microphone track and requires no API or database change. Web typecheck and production build pass. Pointer, keyboard, switch-control/screen-reader activation, microphone failure handling, and focus/visibility cleanup still need browser verification.
