# Shared-browser navigation ports

## Decision

The Web navigation transport accepts HTTP and HTTPS addresses on their default ports. It rejects custom ports before sending keyboard input because the egress proxy permits only HTTP 80 and HTTPS 443. Explicit default ports are normalized by the URL parser.

## Verification

Web typechecking passed. Browser navigation to the default-port example destination still has an unconfirmed intermittent failure. The port validation does not resolve or explain that failure. Worker-side policy application, reachability and page loading need observation.
