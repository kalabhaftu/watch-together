# 0099 Background room chat sound

## Decision

Web and desktop offer an opt-in, device-local sound for new room messages while the room view is hidden. The preference defaults off. Clients exclude the current user’s messages and avoid sounding for initial history and reconnection. When enabled, the room chat event connection can remain open in the background.

The clients synthesize a short tone locally through Web Audio. Browsers and WebViews can require user interaction before audio is available. The preference contains no account or message data.

## Limits

Background connection throttling, audio activation and minimized-window behavior remain unverified in browsers and the native client. A disconnected client does not guarantee a sound for messages recovered from history.
