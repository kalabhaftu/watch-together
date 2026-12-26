# ADR 0079 Room queue suggestions

## Decision

Current room members can suggest an HTTPS video link with an optional title. The room owner can review, approve or remove suggestions from unblocked members. Other members see and can remove only their own suggestions. Development permits HTTP loopback links. Private room-media URLs and local file references cannot be suggested.

Approval holds the room update lock, appends through the existing queue path, increments the queue revision and removes the suggestion in the same transaction. Queue events are published after commit. Suggestions are limited to 100 visible to the owner and 10 per member, with mutation rate limits. Owners do not see suggestions from blocked pairs. Hidden suggestions remain until removed or membership ends and do not consume the visible quota. Approved queue items credit the approving owner. Removing a membership cascades its suggestions.

The Web client exposes a room picker through the command palette and a focused room suggestions page. It does not send notifications for new suggestions. Playback control remains owner-only.

## Verification

Migration 0060 is required. API and Web production builds, API and Web TypeScript checks and Drizzle consistency passed. Database concurrency, permission enforcement, browser interactions and live queue events require runtime verification. Desktop management and configurable playback rights remain future work.
