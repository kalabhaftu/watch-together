# Media worker cancellation recovery

Cancellation and timeout wait at most five seconds for a processor result. Unacknowledged attempts retain their cancellation marker and input. A periodic reconciler removes acknowledged orphan attempts only after checking that the database no longer owns them.

Worker typecheck and build passed. Processor-down and recovery behavior remain unverified.
