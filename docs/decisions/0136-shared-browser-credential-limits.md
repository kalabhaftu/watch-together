# Shared-browser credential and controller limits

## Decision

Authenticated join-credential issuance and controller changes use separate limits of 60 requests per account per minute. With Redis configured, the existing shared limiter enforces these limits across API instances and fails closed when Redis is unavailable. Session stop remains available independently of these limits.

Room membership and owner authorization remain enforced by the shared-browser permissions service. Rate limits do not grant access.

## Verification

API typechecking and compilation cover the integration. Cross-replica behavior and Redis outage handling remain unverified in the target environment.
