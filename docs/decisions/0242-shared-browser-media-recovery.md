# Shared-browser media progress recovery

The Web Neko adapter clears a transient transport error after video resumes playing or its playback time advances with a connected peer. A visible-page watchdog detects a prolonged lack of progress even when the video element does not emit a stall event. Input remains disabled while media is reported stalled or failed.

The watchdog uses playback time as a local signal. It does not prove remote image freshness or audio delivery. Visibility changes reset the observation window to avoid treating background timer throttling as a failure.

Web typecheck, production build and asset budgets passed. Live WebRTC failure and recovery remain unverified.
