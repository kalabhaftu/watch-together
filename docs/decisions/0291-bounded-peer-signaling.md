# Bounded peer signaling

Room peer signaling uses short-lived Redis queues. Connection and command operations have a three-second deadline. A stalled command closes the connection and returns an unavailable response through the room service. Later requests can establish a fresh connection.

The existing room membership, source revision and signaling-role checks remain in the API. Queues retain at most 128 messages, return at most eight per poll and expire after 30 seconds. No local fallback is used when Redis is unavailable.

The API TypeScript check passed. Redis outage and recovery behavior remain unverified at runtime.
