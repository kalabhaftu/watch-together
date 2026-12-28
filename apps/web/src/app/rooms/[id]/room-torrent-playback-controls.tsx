'use client';

export function RoomTorrentPlaybackControls({ visible, phase, error, onStart, onStop }: {
  visible: boolean;
  phase: 'off' | 'connecting' | 'ready' | 'error';
  error: string;
  onStart(): void;
  onStop(): void;
}) {
  if (!visible) return null;
  const active = phase === 'connecting' || phase === 'ready';
  return <section className="playback-stream-controls" aria-label="Torrent playback">
    <p role="status">{phase === 'connecting' ? 'Connecting to torrent peers…'
      : phase === 'ready' ? 'Torrent playback is ready on this device.'
        : 'Connecting contacts public trackers, reveals your network address to peers, and may upload verified pieces while connected.'}</p>
    <button className="button-secondary" type="button" onClick={active ? onStop : onStart}>
      {active ? 'Disconnect from peers' : 'Connect to torrent peers'}
    </button>
    {error ? <p role="alert">{error}</p> : null}
  </section>;
}
