import Link from 'next/link';

export function HelpTopics() {
  return (
    <>
      <section aria-labelledby="guest-access">
        <h2 id="guest-access">Guest access</h2>
        <h3>Can I watch without an account?</h3>
        <p>Open a guest-enabled invitation from the host. You can view supported room video through the invitation while access remains valid. The host can revoke the link.</p>
        <h3>How do I chat or join a call?</h3>
        <p>Continue with a temporary guest account or sign in when prompted in the room. You can also <Link href="/login">sign in</Link> or <Link href="/register">create an account</Link>. Invite-only viewing has fewer features than room membership.</p>
        <h3>Why can’t I see the current video?</h3>
        <p>Some sources, including private uploads and local files, require signed-in room access. Continue with an account if the room offers that option, or ask the host to choose a supported HTTPS video.</p>
      </section>
      <section aria-labelledby="invitations">
        <h2 id="invitations">Invitations</h2>
        <h3>How do I join a room?</h3>
        <p>Open the full invitation link or paste it into <Link href="/join">Join a room</Link>. If the room has a password, enter it when prompted. A locked room can’t accept new joins until the owner unlocks it.</p>
        <h3>How do I share or revoke a link?</h3>
        <p>The room owner can create a link in room settings, choose its expiry and use limit, and choose whether it allows guest viewing. Active links can be revoked there. Treat the link as private and share it only with people you trust.</p>
        <h3>What if my invitation stops working?</h3>
        <p>A link may have expired, reached its use limit, or been revoked. Ask the owner for a new link. Revoking a link also ends access that depends on its guest grant.</p>
      </section>
      <section aria-labelledby="playback">
        <h2 id="playback">Playback</h2>
        <h3>How do I catch up if my video is behind?</h3>
        <p>Use <strong>Catch up on this device</strong> in the room player. It requests the current room position for a loaded video without changing playback for everyone. Some embedded sources, host streams, and unseekable timelines don’t support catch-up.</p>
        <h3>Why is my video paused or silent?</h3>
        <p>Load the current source on your device if prompted. Your browser may require you to press play or enable sound. Check the player’s volume and your browser’s sound settings. YouTube availability and playback options depend on the video and provider.</p>
        <h3>Can I play a discovery result?</h3>
        <p><Link href="/discover">Discover</Link> provides catalog information and watchlist links. A catalog page isn’t a playable video. Add a video link you have permission to use, or choose an available shared source in the room.</p>
      </section>
      <section aria-labelledby="permissions">
        <h2 id="permissions">Room permissions</h2>
        <h3>Who can control playback?</h3>
        <p>The owner manages the source and queue. The owner can allow members to play, pause, seek, change speed, and repeat the current video. Those controls don’t grant permission to change the source or queue.</p>
        <h3>Who can send or moderate chat?</h3>
        <p>The owner can disable new chat messages and edits while existing messages remain visible. Members can report another member’s message. The owner can review reports and remove messages in the room.</p>
      </section>
      <section aria-labelledby="availability">
        <h2 id="availability">Feature availability</h2>
        <h3>Why is a feature missing?</h3>
        <p>Features can depend on your room role, account, device permissions, and server configuration. Shared-browser access may be disabled. Camera, microphone, and screen sharing require device permission and a supported browser.</p>
        <h3>What can I check when the service is slow?</h3>
        <p>Visit <Link href="/connection">Connection status</Link> for API reachability and a local network estimate. Check your internet connection and try refreshing the room if it reconnects.</p>
      </section>
    </>
  );
}
