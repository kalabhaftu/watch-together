# Shared API rate limits

Administrative actions, media and profile mutations, notification preferences and delivery registrations, screening actions, watch history and personal watchlist writes now use the shared limiter when Redis is configured. The process-local bounded limiter remains the fallback when Redis is not configured.

Redis-backed limits use hashed identities and atomic scripts. A configured Redis outage returns 503 for affected operations. This keeps limits from silently becoming per-process during an outage. Requests over the limit return 429.

The API typecheck and build passed. Multi-instance behavior and Redis failure recovery remain unverified in a running environment.
