# 0220 HTTP request correlation

The API generates a random UUID for each request and sets X-Request-Id on ordinary responses. Incoming request IDs are ignored. Structured server-error events include the generated ID when available, allowing operators to correlate a response with restricted logs. Existing error event IDs remain separate.

API typecheck and build passed. Hijacked streaming responses and Web proxy propagation remain unverified. No request content is recorded.
