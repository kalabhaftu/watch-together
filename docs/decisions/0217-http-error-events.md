# HTTP server error events

The global HTTP exception filter records server errors as bounded JSON lines on stderr. Events contain a generated ID, status, method, route template and a short hash of stack frames. Responses include `X-Error-Id` when an event was emitted. Error messages, raw URLs, query strings, request bodies and headers are excluded.

The process emits at most 30 events per minute. The next emitted event includes the count suppressed since the last emission. This is local process logging. It does not send data to an external monitoring provider.

The API typecheck and build passed. Runtime log collection and failure responses remain unverified. Use restricted log access and configure retention in the service manager or log collector.
