'use client';

import { RoomTorrentVideoPicker } from './room-torrent-video-picker';
import type { TorrentVideoChoice } from './room-torrent-runtime';

export function RoomTorrentPlaybackControls({ visible, phase, error, choices, onStart, onStop, onSelect, onShare }: {
  visible: boolean;
  phase: 'off' | 'connecting' | 'selecting' | 'ready' | 'error';
  error: string;
  choices: TorrentVideoChoice[];
  onStart(): void;
  onStop(): void;
  onSelect(index: number): void;
  onShare?: (index: number) => Promise<boolean>;
}) {
  if (!visible) return null;
  const active = phase === 'connecting' || phase === 'selecting' || phase === 'ready';
  return <section className="playback-stream-controls" aria-label="Torrent playback">
    <p role="status">{phase === 'connecting' ? 'Connecting to torrent peers…'
      : phase === 'selecting' ? 'Torrent metadata is ready. Select a video.'
      : phase === 'ready' ? 'Torrent playback is ready on this device.'
        : 'Connecting contacts public trackers, reveals your network address to peers, and may upload verified pieces while connected.'}</p>
    <button className="button-secondary" type="button" onClick={active ? onStop : onStart}>
      {active ? 'Disconnect from peers' : 'Connect to torrent peers'}
    </button>
    {phase === 'selecting' ? <RoomTorrentVideoPicker choices={choices} onSelect={onSelect} onShare={onShare} /> : null}
    {error ? <p role="alert">{error}</p> : null}
  </section>;
}
