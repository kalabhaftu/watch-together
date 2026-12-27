# Shared-browser worker health diagnostics

Worker lease and reconciliation checks classify failures by daemon, image, container, network, configuration, health, policy or extension readiness. Unexpected failures use the runtime category. Logs are rate limited to once per category per minute and omit identifiers, URLs, credentials and Docker response bodies.

The supervisor continues to deny leases on failed verification and uses its existing identity-checked cleanup during reconciliation. The categories identify a failed gate, not the underlying Docker or Chromium cause.

Supervisor compilation checks source compatibility. Rootless Docker failure and recovery behavior remain unverified on the VPS.
