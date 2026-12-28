# Admin active-room count

The version 2 admin overview includes the number of distinct rooms with a non-deleted account present in the last 90 seconds. The original overview retains its response shape. Both routes use the same server-side administrative access check.

The count uses persisted presence and is an estimate over the activity window. It does not indicate an exact instantaneous participant count. Web displays it alongside the total room count.
