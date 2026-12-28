# Configurable HLS targets

The media processor accepts optional per-profile video and audio bitrates and a separate-audio bitrate. Fixed resolutions and wire formats remain unchanged. Defaults match the previous targets. Rates are validated at startup, and video rates must increase across profiles.

Encoding, remux eligibility and size estimates use the same targets. Both Compose configurations pass the settings to the processor. See the [media processing runbook](../../deploy/media-processing/README.md) for names and bounds. Changes apply to newly processed media. FFmpeg output and playback under custom targets remain unverified.
