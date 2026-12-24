import type { PlaybackSnapshot } from './playback-contracts.js';
import { MAX_POSITION_MS } from './playback-validation.js';

/**
 * Materialize the elapsed room position before writing a playback row whose
 * update timestamp changes. Other room updates (stream sessions, ownership
 * changes) must preserve the current playback position instead of snapping
 * clients back to the last stored position.
 */
export function playbackPositionAt(
  snapshot: Pick<PlaybackSnapshot, 'positionMs' | 'isPlaying' | 'playbackRate' | 'updatedAt'>,
  now: Date,
): number {
  if (!snapshot.isPlaying) return snapshot.positionMs;
  const elapsedMs = Math.max(0, now.getTime() - snapshot.updatedAt.getTime());
  return Math.min(MAX_POSITION_MS, snapshot.positionMs + Math.round(elapsedMs * snapshot.playbackRate));
}
