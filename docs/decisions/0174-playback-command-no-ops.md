# Playback commands that already hold

After checking current room permissions and the expected revision, the API returns the existing snapshot for an already-satisfied play, pause, rate or loop command. A seek to the stored position while paused is also a no-op. These commands leave the playback clock and revision unchanged and do not broadcast a new snapshot.

Loading a source always resets playback, and seeking during playback changes its clock. Both continue to write a new revision. A stale expected revision still returns a conflict so a delayed command cannot overwrite a newer action.

The API build verifies source compatibility. Concurrent requests and live client behavior remain unverified.
