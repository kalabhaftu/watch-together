# Guest invitations

Hosts can select **Allow guests to watch without an account** when creating an invitation. The default remains account-only. A signed-out visitor can choose **Join as guest** and enter the room password if needed. The same link still supports signed-in members.

A successful guest redemption uses a separate HttpOnly cookie. The token hash is stored against the invitation and expires at the earlier of four hours or the link’s expiry. Revoking the link ends its guest sessions. The existing account lookup does not accept guest tokens. Guests count toward room capacity while their grants are active. A repeated redemption in the same browser can reuse the current grant for the same link. Anonymous visitors cannot be identified by an account ban. Owners can revoke the guest link or lock the room against new admissions.

Guests can follow direct HTTPS video and supported public HLS in the browser. This flow does not grant chat, voice, screen sharing, private library playback, embedded YouTube, or control of room playback. Videos reach the browser only after the guest chooses to watch the current source. The guest page refreshes the room snapshot every 2.5 seconds and disconnects on a failed refresh.

Apply migration 0053 before starting a build that includes guest access. API typechecking, migration consistency and the Web production build cover source integration. Runtime checks still need a local signed-out browser and migrated database.
