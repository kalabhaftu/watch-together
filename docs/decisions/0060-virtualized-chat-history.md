# ADR 0060: Virtualized Web chat history

Date: 2026-12-15
Status: accepted

## Context

Room and direct-message history use cursor pages, but each older page remains in React state and every loaded message was rendered into the document. Long conversations therefore grow the DOM without bound. The product brief calls for virtualized lists where long message history makes them useful.

## Decision

Use the pinned `@tanstack/react-virtual` 3.15.0 package for Web room and direct-message history. A focused `VirtualizedMessageList` module owns variable-height measurement, stable message-key mapping, overscan, and keeping a focused row mounted while it is outside the visible window. The virtualizer anchors on the current message when older pages prepend and follows new appended messages only while the reader is at the end. Room and DM features keep their existing API cursors and message state; the independent Tauri client is unchanged.

## Consequences and limits

The rendered DOM stays bounded to the visible range plus overscan, while loaded message records remain in memory for paging, edits, replies, and block-filter reconciliation. Browser behavior for long histories, row resizing, keyboard focus, screen readers, and scroll anchoring still needs runtime verification. No API, database, or migration change is required.
