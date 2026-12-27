import type { PlaybackCommand } from './room-playback.js';
import { readPlaybackRequestId } from './room-playback-request.js';

export type GuestPlaybackCommand = Extract<PlaybackCommand, { command: 'play' | 'pause' | 'seek' | 'rate' }>;

/** Guest grants never authorize replacing a source, changing repeat, or advancing a queue. */
export function readGuestPlaybackCommand(value: unknown): GuestPlaybackCommand | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const requestId = readPlaybackRequestId(body);
  if (requestId === null) return null;
  const revision = body.expectedRevision;
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) return null;
  const hasKeys = (...keys: string[]) => Object.keys(body).length === keys.length + (requestId ? 1 : 0) &&
    keys.every((key) => Object.hasOwn(body, key));
  if ((body.command === 'play' || body.command === 'pause') && hasKeys('expectedRevision', 'command')) {
    return { expectedRevision: revision, command: body.command };
  }
  if (body.command === 'seek' && hasKeys('expectedRevision', 'command', 'positionMs') &&
    typeof body.positionMs === 'number' && Number.isSafeInteger(body.positionMs) && body.positionMs >= 0 && body.positionMs <= 604_800_000) {
    return { expectedRevision: revision, command: 'seek', positionMs: body.positionMs };
  }
  if (body.command === 'rate' && hasKeys('expectedRevision', 'command', 'playbackRate') &&
    typeof body.playbackRate === 'number' && Number.isFinite(body.playbackRate) && body.playbackRate >= 0.25 && body.playbackRate <= 2) {
    return { expectedRevision: revision, command: 'rate', playbackRate: body.playbackRate };
  }
  return null;
}
