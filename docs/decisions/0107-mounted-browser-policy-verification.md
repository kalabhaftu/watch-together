# Mounted browser policy verification

## Decision

The shared-browser supervisor checks the actual mounted policies.json content through the Docker archive API when accepting a worker. Reject unexpected archive entries, sizes or bytes. Keep the generated policy and ownership checks in place.

## Limitations

The supervisor typecheck passed. Live Docker archive compatibility and browser policy enforcement require staging verification before public enablement.
