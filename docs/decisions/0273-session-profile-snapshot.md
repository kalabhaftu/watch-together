# 0273 Session profile snapshot

Authenticated API requests now validate the session and read its profile in one joined query. This avoids a second database round trip and ensures both reads use the same statement snapshot. Existing expiry, revocation, account deletion and guest eligibility checks remain in the query.

Revocation after the statement completes takes effect on subsequent requests. Long-lived connections still use their existing revalidation lifecycle.
