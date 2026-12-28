# 0221 Web request correlation

The account, rooms, direct-messages and notifications proxies relay only valid version 4 UUIDs from the API X-Request-Id header. Local validation failures and network failures have no upstream ID. Other proxies retain their existing behavior.

Web typecheck, production build and static asset budgets passed. Live forwarding remains unverified.
