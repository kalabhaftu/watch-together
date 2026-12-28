# Versioned API boundary

The API accepts public application routes under `/v1` and retains the existing unversioned routes for deployed clients. Fastify rewrites the version prefix before routing. Internal service routes remain unversioned. The generated OpenAPI document advertises both boundaries.

The rewrite rejects ambiguous path segments and encoded separators before forwarding. Authentication and authorization continue to run in the same controllers and services. Existing client transports still use unversioned routes. Migrate them in coordinated releases after the server version is available.

The API typecheck and build passed. Proxy forwarding and live client migration remain unverified.
