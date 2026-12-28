# Web voice priority

The optional room call control pauses incoming camera subscriptions after 15 seconds of very poor browser network estimates. It restores only subscriptions it paused after 30 seconds of a recovered estimate, or when the user disables the option. New camera publications are also paused while incoming cameras are paused.

Microphones, screen shares and local camera capture are unaffected. Application round-trip measurements do not trigger this behavior. Browser estimates are approximate and may not reflect media throughput. Verify reconnects, new publications and actual voice continuity in a live call.
