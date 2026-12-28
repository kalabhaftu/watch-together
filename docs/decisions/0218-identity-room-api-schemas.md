# 0218 Account and room API schemas

## Decision

Describe account response envelopes and room summaries and details in focused OpenAPI modules. Keep request validation in the existing controllers and shared contracts. The schemas document successful JSON responses and do not change runtime behavior.

## Verification

API typecheck and build passed. Live response conformance remains unverified. Other API operations still have partial coverage.
