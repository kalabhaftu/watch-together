# ADR 0079 Room queue suggestions

## Decision

Current room members can suggest an HTTPS video link with an optional title. The room owner can review all suggestions and approve or remove them. Other members see and can remove only their own suggestions. Development permits HTTP loopback links. Private room-media URLs and local file references cannot be suggested.

Approval holds the room update lock, appends through the existing queue path, increments the queue revision and removes the suggestion in the same transaction. Queue events are published after commit. Suggestions are limited to 100 per room and 10 per member, with mutation rate limits. Removing a membership cascades its suggestions.

The Web client exposes a room picker through the command palette and a focused room suggestions page. It does not send notifications for new suggestions. Playback control remains owner-only.

## Verification

Migration 0060 is required. API typecheck and production build, Drizzle consistency and Web TypeScript checking passed. Database concurrency, permission enforcement, browser interactions and live queue events require runtime verification. Desktop management and configurable playback rights remain future work.
