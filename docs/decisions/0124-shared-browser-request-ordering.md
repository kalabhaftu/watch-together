# Shared-browser request ordering

## Decision

The Web shared-browser panel ignores status responses superseded by a newer refresh or session action. Start, stop and controller changes invalidate older reads and defer background refreshes until the action finishes. A manual refresh supersedes an in-flight background read. Join responses are discarded if the room or active session changed while the request was pending.

This prevents an older status response from hiding a newly started session or restoring a stopped one. A staging smoke confirmed start, signaling and stop. A headless attempt did not expose the join control within its timeout, so actual media, navigation, audible output and filtering remain unverified. The race was identified in source review and has not been established as the sole cause of the staging timeout.
