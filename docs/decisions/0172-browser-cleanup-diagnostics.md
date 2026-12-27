# Shared-browser cleanup diagnostics

The supervisor records a bounded cleanup stage and, when available, a Docker HTTP status. Network inspection, identity validation, disconnection and removal have separate stages. Repeated failures for the same stage are logged at most once per minute per supervisor process.

Logs omit session identifiers, container names, credentials, raw Docker responses and URLs. Cleanup still verifies managed identities before disconnecting or removing resources. A failed cleanup retains the stopping state for reconciliation.

The supervisor build covers the source change. Live rootless Docker cleanup and retry remain unverified.
