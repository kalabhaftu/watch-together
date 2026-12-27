# Web playback clock and snapshot ordering

Web playback estimates server clock offset from the midpoint of measured playback requests. It retains up to eight samples for 60 seconds and prefers the lowest round-trip time. Stream timestamps seed the estimate when no recent request sample exists. The estimate is approximate and can be affected by asymmetric network delays and server processing.

An empty playback response can race with the first source load. Once a playback row exists, Web ignores earlier empty responses and older revisions. The API retains the row until the room is deleted. Requests belonging to a different active room are ignored.

Web TypeScript checking passed. Real network timing, reconnect ordering and synchronized playback under constrained connections remain unverified.
