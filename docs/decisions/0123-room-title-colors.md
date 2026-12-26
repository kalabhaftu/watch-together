# Room title colors

## Decision

The room owner can set or reset a six-digit hexadecimal title color. The API authorizes current membership for reads and checks ownership under a room lock for writes. The value is normalized to uppercase and constrained in the database. Migration 0079 adds a nullable column, preserving the default for existing rooms.

`GET /rooms/:id/title-color` returns `roomId`, `color` and `canManage`. `PATCH` accepts `{ "color": "#RRGGBB" }` or `{ "color": null }` and returns the same shape. Updates are rate limited and recorded as room detail activity.

Web applies the color to the room header. To keep text readable on the dark interface, low-contrast colors are lightened for display while the selected value remains unchanged. Native controls and live multi-user verification remain open.
