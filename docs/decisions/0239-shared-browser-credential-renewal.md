# Shared-browser credential renewal

Web retries transient credential renewal failures with bounded backoff while the current grant remains valid. An expired grant, a permanent error or a failed role change disconnects the viewer and asks the user to join again. A grant capped by session expiry is not renewed.

The API remains responsible for membership, grant expiry and controller authorization. The client cannot extend a grant locally. Browser background scheduling and network failures can still interrupt renewal.

Web typecheck, production build and asset budgets passed. Live renewal, role changes and browser reconnection remain unverified.
