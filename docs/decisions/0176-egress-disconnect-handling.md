# Shared-browser egress disconnect handling

The egress proxy installs error handlers before awaiting DNS or upstream connections. HTTP request and response errors and upstream response errors also close the affected stream. A pending tunnel retains its capacity slot until its work finishes.

Duplicate public DNS answers are collapsed after validation. Any non-global or malformed answer still rejects the entire destination. This preserves address pinning while accommodating resolvers that repeat answers.

The source checks do not establish the cause of the intermittent staging navigation failure. Rootless Docker, Chromium navigation and media delivery still require live verification.
