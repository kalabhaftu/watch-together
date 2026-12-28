# Web guest-room recovery

Guest room polling retries network failures, timeouts, rate limits and server errors with bounded exponential backoff. Playback controls are disabled while reconnecting. A definitive client error clears room state immediately. Failed revalidation spanning at least one minute also clears cached room media while polling continues. A successful response restores the room.

Native guest video uses the room clock estimate and the existing play-intent guard. It seeks paused video to the authoritative position, corrects small drift while playing, and limits seeks to the available media range. The member player shares the seekable-range helper.

The generated OpenAPI contract also describes existing screening list, create, RSVP and cancel operations. These descriptions do not change authorization or runtime validation.

API and Web builds, Web typecheck and asset budgets passed. Browser reconnection, playback and served OpenAPI behavior remain unverified.
