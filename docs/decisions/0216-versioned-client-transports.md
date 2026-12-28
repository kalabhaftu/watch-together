# Versioned client transports

Web API proxies and the desktop Rust transport now target `/v1`. Desktop JSON, event streams, uploads, downloads and private media share the guarded URL builder. Web proxies use the shared TypeScript version prefix.

The API must be released before the updated clients. Android continues using the supported unversioned routes. No automatic fallback retries mutations. Web and API typechecks and builds passed, Web asset budgets passed, and offline Cargo check passed. Live cross-platform behavior and proxy forwarding remain unverified.
