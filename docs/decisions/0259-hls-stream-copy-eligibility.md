# HLS stream-copy eligibility

The media processor can copy an exact-size H.264 rendition when its known bitrate fits the target, its pixel format and profile are compatible, and a bounded keyframe probe confirms segment alignment. Separate audio is handled by the existing audio processing path.

Copied output is validated before promotion. Invalid copied output falls back to encoding in a clean location. Cancellation, time and storage limits continue to apply. Inputs that cannot be verified use the encoding path.

Real FFmpeg playback and resource savings remain unverified.
