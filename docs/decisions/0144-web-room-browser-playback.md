# Web room shared-browser playback verification

## Decision

The staging diagnostic supports a Web UI mode. It creates a disposable room through the API, then starts, joins and stops the browser using the visible room controls. It observes WebRTC statistics and the panel playback status without printing credentials or candidate addresses. Cleanup retries session termination and checks the disposable room ownership before removal.

## Verification

The deployed Web room UI started, joined and stopped a session in headless Brave/Chromium. The panel reported video playing. The peer connected over a UDP TURN relay and decoded 15 frames at 1280 pixels wide. The browser used a loopback SSH tunnel for HTTPS requests during verification because direct asset loading was slow. An earlier playback pass decoded 25 frames. All supervisor session records were stopped and the trusted containers were healthy after the earlier pass.

The probe did not verify audible output, effective filtering, or control from a second account. One ICE candidate error was reported while the selected relay connection remained connected.
