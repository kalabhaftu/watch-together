'use client';
import { ThemeSelect } from '../../ui/theme-select';


import { useEffect, useState } from 'react';
import type { PlaybackSnapshot } from '../../playback-contracts';
import type { YouTubePlaybackCommand } from '../../rooms/[id]/use-youtube-playback';
import { expectedPlaybackPositionSeconds, playbackNowMs } from '../../rooms/[id]/playback-sync-clock';
import styles from './guest-room.module.css';

export type GuestControlIntent = YouTubePlaybackCommand;

export function GuestPlaybackControls({ snapshot, offset, duration, enabled, busy, onCommand }: {
  snapshot: PlaybackSnapshot;
  offset: number;
  duration: number;
  enabled: boolean;
  busy: boolean;
  onCommand(command: GuestControlIntent): void;
}) {
  const [now, setNow] = useState(() => playbackNowMs());
  const [dragPosition, setDragPosition] = useState<number | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(playbackNowMs()), 500);
    return () => window.clearInterval(timer);
  }, []);
  if (!enabled) return null;
  const position = dragPosition ?? expectedPlaybackPositionSeconds(snapshot, offset, now);
  const max = Number.isFinite(duration) && duration > 0 ? duration : Math.max(1, position);
  return (
    <div className={styles.transport} aria-label="Room playback controls">
      <button type="button" className="button-secondary" disabled={busy}
        onClick={() => onCommand({ command: snapshot.isPlaying ? 'pause' : 'play' })}>
        {snapshot.isPlaying ? 'Pause' : 'Play'}
      </button>
      <input type="range" aria-label="Seek room playback" min={0} max={max} step={0.1}
        value={Math.min(position, max)} disabled={busy || duration <= 0}
        onChange={(event) => setDragPosition(Number(event.target.value))}
        onPointerUp={() => {
          if (dragPosition !== null) onCommand({ command: 'seek', positionMs: Math.round(dragPosition * 1000) });
          setDragPosition(null);
        }}
        onKeyUp={() => {
          if (dragPosition !== null) onCommand({ command: 'seek', positionMs: Math.round(dragPosition * 1000) });
          setDragPosition(null);
        }}
        onBlur={() => setDragPosition(null)}
        onPointerCancel={() => setDragPosition(null)}
      />
      <ThemeSelect aria-label="Room playback speed" value={snapshot.playbackRate} disabled={busy}
        onChange={(event) => onCommand({ command: 'rate', playbackRate: Number(event.target.value) })}>
        {[...new Set([0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, snapshot.playbackRate])].sort((a, b) => a - b)
          .map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
      </ThemeSelect>
    </div>
  );
}
