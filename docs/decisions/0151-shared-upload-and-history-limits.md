# Shared upload and history limits

## Decision

Message attachment uploads, profile photo saves and watch-history recording use the shared rate limiter when Redis is configured. Removal operations retain local limits so users can remove their data during a Redis outage. Account blocking also retains its local limit to preserve access to the privacy control.

## Verification

API typechecking and compilation passed. Cross-replica enforcement and outage behavior remain unverified.
