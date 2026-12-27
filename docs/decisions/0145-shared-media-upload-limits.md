# Shared media upload limits

## Decision

Media upload creation, part uploads, completion and shared subtitle creation use the shared rate limiter when Redis is configured. Existing per-account limits and windows remain in place. Part limits are consumed before taking the upload lock so Redis latency does not hold that lock.

Upload cancellation, media deletion and subtitle deletion retain their local limits. Users can still free storage during a Redis outage. Upload authorization and storage quotas remain enforced in the existing database and storage paths.

## Verification

API typechecking and compilation passed. Redis outage and concurrent upload behavior require runtime verification across replicas.
