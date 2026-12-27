# Shared YouTube provider quotas

## Decision

Search, playlist browsing and playback eligibility reserve their existing request budgets before calling the provider. When `REDIS_URL` is configured, a Redis Lua operation atomically checks and updates the daily and per-account counters. Daily limits follow Pacific time. Search, playlist and eligibility account limits use rolling one-hour windows.

The search budget is 40 requests per day and 5 per account per rolling hour. The hourly window lets members refine searches throughout the day while preserving the global daily budget. Playlist browsing allows 1,000 per day and 30 per account per hour. Eligibility allows 4,000 per day and 60 per account per hour. Counters cover requests attempted, including provider failures.

Without `REDIS_URL`, bounded process-local counters are used. A configured Redis failure returns 503 before a provider call. The popular-video feed retains its separate ten-minute process-local cache and is outside these quotas.

API typecheck and build passed. Redis runtime behavior, rollover and live provider requests remain unverified.
