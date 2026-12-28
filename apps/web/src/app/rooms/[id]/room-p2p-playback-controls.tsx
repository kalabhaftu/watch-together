'use client';

export function RoomP2pPlaybackControls({ visible, owner, hasFile, phase, error, onStart, onStop }: {
  visible: boolean;
  owner: boolean;
  hasFile: boolean;
  phase: 'off' | 'hosting' | 'connecting' | 'connected' | 'error';
  error: string;
  onStart(): void;
  onStop(): void;
}) {
  if (!visible) return null;
  const active = phase === 'hosting' || phase === 'connecting' || phase === 'connected';
  const status = phase === 'hosting' ? 'Sharing file ranges with room members.'
    : phase === 'connecting' ? 'Connecting to the room host…'
      : phase === 'connected' ? 'Connected to the host’s file.'
        : owner && !hasFile ? 'Select the matching file to share it directly.'
          : 'Direct file sharing can reveal your network address to peers.';
  return <section className="playback-stream-controls" aria-label="Direct file sharing">
    <p role="status">{status}</p>
    {active ? <button className="button-secondary" type="button" onClick={onStop}>Stop direct sharing</button>
      : <button className="button-secondary" type="button" disabled={owner && !hasFile} onClick={onStart}>
        {owner ? 'Share file directly' : 'Connect to host file'}
      </button>}
    {error ? <p role="alert">{error}</p> : null}
  </section>;
}
