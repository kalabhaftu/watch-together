# Web monotonic playback clock

Web member and guest players use a wall-time-shaped monotonic clock for playback estimates and request timing. Changing the device wall clock no longer immediately shifts the expected playback position.

The lowest-latency recent request remains the preferred offset sample. A sufficiently large offset change, beyond the latency uncertainty of both requests, discards older samples. This also allows recovery when the browser monotonic clock pauses during system sleep. Stream timestamps remain a fallback when no recent request sample exists.

Web typecheck, production build and asset budgets passed. Device clock changes, sleep and live synchronization remain unverified.
