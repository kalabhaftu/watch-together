export function DesktopHelpTopics() {
  return (
    <section className="desktop-playback-settings" aria-labelledby="desktop-help-title">
      <h3 id="desktop-help-title">Help</h3>
      <details><summary>How does guest access work?</summary><p>Open a guest-enabled invitation from the host. Access lasts while the invitation remains valid. Sign in or use a temporary guest account when prompted for room membership.</p></details>
      <details><summary>Why did my invitation stop working?</summary><p>It may have expired, reached its use limit, or been revoked. Ask the owner for a new link. Locked rooms cannot accept new joins.</p></details>
      <details><summary>How do I catch up with playback?</summary><p>Use Catch up locally in the room player when available. Check the player volume and load the matching source if prompted.</p></details>
      <details><summary>Who can control the room?</summary><p>The owner manages sources and the queue and can grant members playback controls. Chat and device permissions may also limit available actions.</p></details>
    </section>
  );
}
