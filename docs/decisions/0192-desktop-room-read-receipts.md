# Desktop room read receipts

The desktop chat advances the room's read position only while the window is focused, the conversation is visible and the latest messages are at the bottom of the list. It debounces updates and retries transient failures. The API validates the active account and membership and advances positions monotonically.

The author sees read-through counts for up to 50 recent messages. The desktop client refreshes counts every 15 seconds while visible. Native commands restrict request identifiers and validate responses, with account checks around receipt reads. Only the author can retrieve counts from the API.

Desktop TypeScript and offline Cargo checks passed. Native window focus, scrolling, multi-account read positions and live receipt updates remain unverified.
