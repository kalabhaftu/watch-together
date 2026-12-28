import type { PlaybackSnapshot } from '../../playback-contracts';

/** A wall-time-shaped clock that does not jump when the device clock changes. */
export function playbackNowMs(): number {
  if (typeof performance !== 'undefined' && Number.isFinite(performance.timeOrigin)) {
    return performance.timeOrigin + performance.now();
  }
  return Date.now();
}

export function expectedPlaybackPositionSeconds(
  snapshot: PlaybackSnapshot,
  serverOffsetMs: number,
  nowMs: number,
): number {
  const base = snapshot.positionMs / 1_000;
  if (!snapshot.isPlaying) return base;
  const updatedAtMs = Date.parse(snapshot.updatedAt);
  if (!Number.isFinite(updatedAtMs)) return base;
  const elapsed = Math.max(0, nowMs + serverOffsetMs - updatedAtMs) / 1_000;
  return base + elapsed * snapshot.playbackRate;
}
