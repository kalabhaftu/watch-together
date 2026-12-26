# ADR 0078 Room screenings

## Decision

Room owners can schedule a screening in an existing room up to 90 days ahead. Current members can view upcoming screenings and set a going, maybe, or declined RSVP. Owners can cancel a future screening. Scheduling does not start playback or create a new room.

The API serializes changes with the room lock and stores RSVPs against current membership. Leaving or being removed from a room deletes the associated RSVP. A bounded worker checks every 30 seconds for screenings starting within ten minutes and records each processed reminder with the RSVP. Only going and maybe members receive reminders. The notification feed rechecks current membership and coalesces reminders by room.

The Web client can download an iCalendar event. Its start time is stored in UTC and displayed in the viewer's local time. No duration is assumed.

## Compatibility

Migration 0059 adds screening tables and the notification kind. Existing notification clients omit screening reminders unless they request `includeScreenings=1`. The existing account export remains version 2 for older clients and excludes screening data. Updated Web and Desktop clients request version 3, which includes the current user's RSVPs and screenings for rooms they currently own, together with all notification records.

## Verification

Typechecks and build results are recorded in the progress tracker. PostgreSQL migration application, concurrent membership changes, reminder delivery, push delivery, calendar imports and browser interaction require runtime verification. Desktop and native screening management remain future parity work.
