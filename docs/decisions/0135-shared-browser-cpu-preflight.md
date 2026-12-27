# Shared-browser CPU capacity preflight

## Decision

The supervisor checks Docker's reported CPU count against `SHARED_BROWSER_WORKER_CPUS` during preflight. An unavailable or insufficient count fails configuration before creating a worker. The setting remains explicit so the operator can choose a resource budget. Stop and cleanup retain their existing daemon checks.

## Verification

Supervisor typecheck and build passed. The new preflight has not been deployed or exercised against the VPS Docker daemon. The staging worker is configured separately. See the [recovery runbook](../../deploy/shared-browser/VPS_RECOVERY.md).
