# Web room settings and subtitle navigation

The existing room settings section links to cover, join and moderation pages. The cover preview uses the authorized room image endpoint. Join settings are linked for owners, and moderation is linked for owners and moderators. The destination APIs continue to enforce permissions.

The existing private-library and room-queue subtitle managers link to their destination-specific subtitle search pages. Links do not prefetch these private routes. Navigating to a room settings or search page leaves the room workspace until the user returns.

Browser navigation, cover rendering and provider imports remain unverified.
