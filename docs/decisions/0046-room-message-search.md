# ADR 0046: Indexed room-message search

Date: 2026-12-03
Status: Web/API/Tauri source is implemented; migration and runtime behavior remain unverified.

## Context

The master development prompt requires search for persistent room and direct messages. Room history is already paginated and author edits/deletes retain tombstones, so search must use the same membership and block visibility rules without surfacing deleted content.

## Decision

- Add authenticated `GET /rooms/:id/messages/search` with a bounded query, a maximum page size of 30, and newest-first sequence pagination. Search cursors bind to both the room and normalized query so a cursor cannot skip results after the query changes.
- Use PostgreSQL `websearch_to_tsquery('simple', query)` with a partial GIN expression index over undeleted message content. Do not run unbounded substring scans.
- Require current room membership; omit messages from authors blocked in either direction and exclude deleted tombstones. Search does not mark room-mention notifications as read and does not persist the query or result history.
- Limit each account to 60 search requests per minute per API process. The limit is process-local and needs shared coordination before multi-instance scale.
- Keep shared request/response validation in `packages/contracts/room-message-search.ts`. The web room chat composes a separate explicit-submit panel and paginated result state hook. New-message and mutation wake-ups, reconnects, and visible-page recovery refresh active search results.

## Consequences and limits

Migration `0034` adds the partial GIN index and is applied to the isolated verification database. API/web typechecks and production builds plus Drizzle consistency passed; no tests were run. Tauri source uses shared-contract 20-result cursor pages, strict response validation, and refresh after room events/reconnects plus visible-only 30-second recovery; search state clears on room/account changes and unavailable access. Desktop Rust formatting, TypeScript syntax-only transpilation, and diff checks passed; desktop typecheck, native build/runtime, PostgreSQL query planning/authorization/index usage, and browser behavior remain unverified. Android search remains open. Search uses PostgreSQL's `simple` text configuration and therefore does not apply language stemming.
