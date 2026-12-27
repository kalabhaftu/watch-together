# Shared room and social limits

Room and social operations using the application rate limiter now reserve their fixed-window bucket through Redis when configured. Existing scope names and limits are unchanged. Redis failure returns 503 before the operation. Without Redis, the in-process limiter remains the fallback.

Redis bucket tracking is bounded separately per scope so a busy room feature cannot exhaust the login or another feature's bucket index. Existing bucket keys remain valid across the change. The previous shared index expires normally. Targeted invitation attempts now reserve their bucket before opening the database transaction, including attempts later rejected by authorization or duplicate checks.

API typechecking passed. Cross-replica enforcement, expiry and Redis outage behavior remain unverified in a running environment. Administrative, notification, media and other domains retain their existing limiter behavior.
