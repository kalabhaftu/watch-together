# Restricted Web HTTP metrics

## Decision

The Web page at `/admin/http-metrics` presents the instance and cluster snapshots from the existing admin-only API. It uses the shared admin frame, displays five one-minute intervals and exposes route templates only for the instance view. The page can be refreshed manually and cancels requests when the viewer or scope changes.

The Web proxy accepts only the two known scopes, forwards the session cookie to the fixed API endpoints and validates a bounded response. The API checks the administrator allowlist and the current verified account on every request. Responses are not cached. The shared contract validates counts, timestamps, latency bounds and interval totals, and discards unknown fields.

Cluster results require reachable Redis and remain best effort. They exclude the current ten-second bucket. A missing p95 bound can indicate no requests or latency above the largest histogram bucket. The instance view resets on process restart.

The page is available by URL. A link from the administration overview remains to be added when the Web navigation work is integrated.

## Verification

API compilation, Web typechecking and diff checks passed. Live administrator authorization, Redis behavior, browser rendering and the production Web build remain unverified. Platform administration remains Web-only.
