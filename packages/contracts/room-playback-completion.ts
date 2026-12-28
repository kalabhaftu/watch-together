import { readPlaybackRequestId } from './room-playback-request';

export const MAX_PLAYBACK_POSITION_MS = 7 * 24 * 60 * 60 * 1_000;

export type PlaybackCompletionInput = { expectedRevision: number; positionMs: number; requestId?: string };

export function readPlaybackCompletionInput(value: unknown): PlaybackCompletionInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !['expectedRevision', 'positionMs', 'requestId'].includes(key))) return null;
  const requestId = readPlaybackRequestId(body);
  if (requestId === null || !Number.isSafeInteger(body.expectedRevision) || (body.expectedRevision as number) < 0 ||
    !Number.isSafeInteger(body.positionMs) || (body.positionMs as number) < 0 ||
    (body.positionMs as number) > MAX_PLAYBACK_POSITION_MS) return null;
  return {
    expectedRevision: body.expectedRevision as number, positionMs: body.positionMs as number,
    ...(requestId ? { requestId } : {}),
  };
}
