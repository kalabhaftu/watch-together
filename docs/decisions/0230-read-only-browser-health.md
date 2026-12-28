# Shared-browser read-only health checks

Health checks now fail closed when a required network, endpoint or policy volume is missing. Resource creation remains in the start path. This avoids recreating resources during stop or revocation.

Supervisor typecheck passed. Live Docker behavior remains unverified.
