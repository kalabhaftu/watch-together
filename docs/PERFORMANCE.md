# Performance

No product performance measurements exist yet. Do not claim low-bandwidth optimization, startup targets, or playback quality before measuring them on named devices and network profiles.

When relevant clients and media functions are implemented, record the revision, device/OS/browser, room size, media type, network latency/loss/bandwidth, measurement tool, sample count and result. Track web transfer size and Core Web Vitals, API and database latency, socket event latency, reconnect time, playback drift, desktop startup/memory, Android startup/APK size/battery and media bandwidth. Define budgets from representative low-end devices and user experience needs, then add regression thresholds. Shared browser and media workers also require CPU, memory and concurrency limits.

The current API only exposes a liveness route; no performance claim is made from the local smoke request.
