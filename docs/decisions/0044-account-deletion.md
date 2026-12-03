# ADR 0044: Account deletion preserves shared watch-party history

Date: 2026-12-03
Status: accepted; API/web/Tauri source is implemented. PostgreSQL, browser, desktop, and LiveKit behavior remain unverified.

## Context

Deleting a user row would cascade through direct conversations and room-owned records. That could erase another person's message history or remove shared playback queue items that the current playback snapshot references. Account deletion also has to stop future access and writes, clean private records, handle room memberships and invitations, and avoid races with room joins and profile updates.

## Decision

- Require the signed-in user to re-enter the current password and type `DELETE`. The same-origin web proxy strictly validates `DELETE /auth/account`; successful deletion clears all server sessions and the browser cookie.
- Keep the user row as a tombstone with `deleted_at`, a non-reusable invalid email address, and a non-verifiable password hash. Replace the profile with a generic `Deleted account` identity and remove presence. Hide tombstones from search and new friend relationships.
- Preserve friendships, blocks, direct conversations, and authored direct messages. Existing peers can read prior direct-message history as read-only; new conversations, messages, and typing are denied.
- Preserve authored room messages and room activity, along with shared room queues, watchlists, and pinned-message records. Those records retain referential integrity and existing playback references; optional pin attribution can be cleared without removing the shared pin. Remove reactions and end every room membership. Require all owned rooms to be transferred before deletion.
- Remove private watch history, personal watchlists, notifications and preferences, push subscriptions/outbox rows, sessions, auth challenges/email jobs, friend requests and the deleted user's DM read positions. Remove the account's reusable links, targeted room invitations and bans targeting it.
- Perform persistent cleanup and tombstoning in one PostgreSQL transaction. Lock affected rooms in sorted order before the account row; after locking the account, compare current memberships to the preflight set and retry the transaction when a concurrent join changed it. Account-sensitive write paths recheck `deleted_at` under their user-row lock.
- After commit, revoke same-process room streams and request LiveKit participant disconnection. If the provider is unavailable, account deletion stays committed; minted LiveKit tokens expire within five minutes. Email or push provider requests already in flight cannot be recalled.
- Clear unsent room/direct-message outboxes on the browser that completes deletion. The Tauri client similarly attempts to clear both local IndexedDB outboxes after server success and marks the account deleted in a process-local guard before cleanup so in-flight queue work cannot recreate drafts in that process. If IndexedDB cleanup fails, local drafts may remain after restart; the server rejects sends for the deleted account, which cannot sign in again. Offline drafts on other devices remain local and cannot be erased remotely.

## Consequences and limits

Migration `0032` adds nullable `users.deleted_at`; it is generated but unapplied. Existing room queues, playback, room messages, activity, and room watchlists do not cascade because their parent user row remains. Deletion fails with `409 ROOMS_REQUIRE_TRANSFER` while the account owns rooms. API/web typechecks and production builds, API build, Drizzle consistency, Rust formatting, and offline Cargo metadata passed; the Tauri delete command formatting and local TypeScript syntax checks passed for the current source slice. No tests were run. PostgreSQL concurrency and cleanup, browser interaction, desktop UI/native behavior, LiveKit/provider behavior, and in-flight outbox delivery remain unverified. Database backups and local drafts on other devices are outside the deletion transaction.
