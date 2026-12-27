# Shared-browser overlapping grants

Issuing a new grant no longer invalidates an existing connection for the same account. The API retains up to 16 active grants per account and browser session and removes expired or revoked grants on issuance. At the limit, issuance returns HTTP 429. Room membership and controller permissions are still checked by the API and revalidated by the gateway.

The gateway derives a separate Neko identity per grant. Existing WebSocket connections retain their original grant until expiry or revocation. Browser tabs share the same scoped cookie, so a new handshake may use the most recently issued grant. Permission changes close affected sockets before updating the Neko profile.

The gateway bounds overlapping identities to twice the connection limit and retires identities without an open socket after 30 seconds of inactivity. Live multi-tab, rotation, capacity and revocation behavior remain unverified. API and gateway typechecks passed.
