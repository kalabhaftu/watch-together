import { dateField, ID_PATTERN, isRecord, safeMediaUrl, stringField, titleField, type ProxyValidationResult } from './room-proxy-utils';

export type PlaybackSnapshot = {
  roomId: string;
  revision: number;
  sourceUrl: string | null;
  title: string | null;
  positionMs: number;
  isPlaying: boolean;
  playbackRate: number;
  loop: boolean;
  currentQueueItemId: string | null;
  updatedAt: string;
};

export function parsePlaybackCommandBody(value: Record<string, unknown>): ProxyValidationResult<Record<string, unknown>> {
  const expectedRevision = value.expectedRevision;
  const command = value.command;
  if (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    return { ok: false, message: 'Refresh playback and try again.' };
  }
  if (command === 'load') {
    const sourceUrl = safeMediaUrl(value.sourceUrl);
    const title = typeof value.title === 'string' ? value.title.trim() : '';
    if (!sourceUrl || !title || title.length > 120) return { ok: false, message: 'Use a supported media URL and title.' };
    return { ok: true, value: { expectedRevision, command, sourceUrl, title } };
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

function playbackSnapshot(value: unknown, expectedRoomId: string): PlaybackSnapshot | null {
  if (!isRecord(value)) return null;
  const roomId = stringField(value, 'roomId', 36);
  const revision = value.revision;
  const sourceUrl = value.sourceUrl === null ? null : safeMediaUrl(value.sourceUrl);
  const title = value.title === null ? null : titleField(value.title);
  const positionMs = value.positionMs;
  const isPlaying = value.isPlaying;
  const playbackRate = value.playbackRate;
  const loop = value.loop;
  const currentQueueItemId = value.currentQueueItemId;
  const updatedAt = dateField(value, 'updatedAt');

  if (
    !roomId || !ID_PATTERN.test(roomId) || roomId !== expectedRoomId ||
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    (value.sourceUrl !== null && sourceUrl === null) ||
    (value.title !== null && !title) ||
    typeof positionMs !== 'number' || !Number.isSafeInteger(positionMs) || positionMs < 0 || positionMs > 7 * 24 * 60 * 60 * 1_000 ||
    typeof isPlaying !== 'boolean' ||
    typeof playbackRate !== 'number' || !Number.isFinite(playbackRate) || playbackRate < 0.25 || playbackRate > 2 ||
    typeof loop !== 'boolean' ||
    (currentQueueItemId !== null && (typeof currentQueueItemId !== 'string' || !ID_PATTERN.test(currentQueueItemId))) ||
    !updatedAt
  ) {
    return null;
  }
  return {
    roomId,
    revision,
    sourceUrl,
    title,
    positionMs,
    isPlaying,
    playbackRate,
    loop,
    currentQueueItemId,
    updatedAt,
  };
}

export function playbackResponse(value: unknown, expectedRoomId: string) {
  if (!isRecord(value)) return null;
  const serverTime = dateField(value, 'serverTime');
  const playback = value.playback === null ? null : playbackSnapshot(value.playback, expectedRoomId);
  if (!serverTime || (value.playback !== null && !playback)) return null;
  return { playback, serverTime };
}
