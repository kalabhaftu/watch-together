# ADR 0047: Indexed direct-message search

Date: 2026-12-03
Status: accepted; web/API source is implemented, while PostgreSQL and browser behavior remain unverified.

## Context

People need to find older text in a direct-message conversation without downloading the entire history. Conversation membership is meaningful only while the friendship exists and neither person blocks the other, so search must repeat the same authorization as history reads.

## Decision

- Add authenticated `GET /direct-messages/conversations/:id/messages/search`. Search is scoped to one canonical conversation and uses the same transaction-scoped account, conversation, friendship, and bidirectional block checks as history.
- Use PostgreSQL `websearch_to_tsquery('simple', ...)` with a GIN index over message content. Return newest-first pages of up to 30 messages; query text is limited to 120 Unicode code points.
- Bind opaque pagination cursors to both the conversation and a SHA-256 hash of the normalized query. Limit each account to 60 searches per minute per API process.
- Do not advance direct-message read positions or clear notifications as a side effect of search.
- Validate the request and response in the same-origin Next.js proxy using the shared `packages/contracts/direct-message-search.ts` contract. The web thread submits explicitly, renders plain text, loads older results on demand, and refreshes the active query on the existing content-free conversation wake-up.

## Consequences and limitations

Migration 0035 adds the expression GIN index and is applied to the isolated verification database. API/web typechecks and builds plus Drizzle consistency passed; no tests were run. PostgreSQL query planning, authorization, browser interaction, and paging remain unverified. The `simple` text configuration does not apply language stemming; rate limits and message wake-ups are process-local. Desktop and Android search, and direct-message edits/deletes, remain open.
