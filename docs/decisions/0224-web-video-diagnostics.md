# 0224 Web video diagnostics

The room player shows a buffering status after a brief delay when its local HTML video lacks future data. The player settings offer browser-reported dimensions, duration, buffered time, playback speed and frame counters. Sampling runs only while the information section is open.

The diagnostics do not expose URLs or infer codecs. Embedded providers and host streams do not expose these values through the local video element used by this control. Existing HLS quality estimates remain available separately.

Web typecheck, production build and asset budgets passed. Browser playback and accessibility behavior remain unverified.
