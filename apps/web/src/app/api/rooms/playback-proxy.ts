import {
  readPlaybackResponse,
  readPlaybackSource,
} from '../../../../../../packages/contracts/room-playback';
import type { PlaybackSnapshot } from '../../../../../../packages/contracts/room-playback';
import type { ProxyValidationResult } from './room-proxy-utils';
import { readPlaybackRequestId } from '../../../../../../packages/contracts/room-playback-request';

export type { PlaybackSnapshot };

const ALLOW_INSECURE_LOCALHOST = process.env.NODE_ENV === 'development';

export function parsePlaybackCommandBody(value: Record<string, unknown>): ProxyValidationResult<Record<string, unknown>> {
  const requestId = readPlaybackRequestId(value);
  if (requestId === null) return { ok: false, message: 'Invalid playback request ID.' };
  const parsed = parseCommand(value);
  return parsed.ok && requestId ? { ok: true, value: { ...parsed.value, requestId } } : parsed;
}

function parseCommand(value: Record<string, unknown>): ProxyValidationResult<Record<string, unknown>> {
  const expectedRevision = value.expectedRevision;
  const command = value.command;
  if (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    return { ok: false, message: 'Refresh playback and try again.' };
  }
  if (command === 'load') {
    const source = readPlaybackSource(value.source, ALLOW_INSECURE_LOCALHOST);
    const title = typeof value.title === 'string' ? value.title.trim() : '';
    if (!source || !title || Array.from(title).length > 120 || new TextEncoder().encode(title).byteLength > 480) {
      return { ok: false, message: 'Use a supported media source and title.' };
    }
    return { ok: true, value: { expectedRevision, command, source, title } };
  }
  if (command === 'seek') {
    const positionMs = value.positionMs;
    if (typeof positionMs !== 'number' || !Number.isSafeInteger(positionMs) || positionMs < 0 || positionMs > 7 * 24 * 60 * 60 * 1_000) {
      return { ok: false, message: 'Choose a valid playback position.' };
    }
    return { ok: true, value: { expectedRevision, command, positionMs } };
  }
  if (command === 'rate') {
    const playbackRate = value.playbackRate;
    if (typeof playbackRate !== 'number' || !Number.isFinite(playbackRate) || playbackRate < 0.25 || playbackRate > 2) {
      return { ok: false, message: 'Choose a playback rate from 0.25× to 2×.' };
    }
    return { ok: true, value: { expectedRevision, command, playbackRate } };
  }
  if (command === 'loop') {
    if (typeof value.loop !== 'boolean') return { ok: false, message: 'Choose a valid repeat setting.' };
    return { ok: true, value: { expectedRevision, command, loop: value.loop } };
  }
  if (command === 'play' || command === 'pause') {
    return { ok: true, value: { expectedRevision, command } };
  }
  return { ok: false, message: 'Unknown playback command.' };
}

export function playbackResponse(value: unknown, expectedRoomId: string) {
  return readPlaybackResponse(value, expectedRoomId, ALLOW_INSECURE_LOCALHOST);
}
