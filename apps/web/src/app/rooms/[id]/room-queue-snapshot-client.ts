import { readRoomQueue, type RoomQueue } from '../../playback-contracts';
import { RoomRequestError } from '../../room-request';

const QUEUE_TAG = /^"[0-9a-f]{64}"$/;

export async function loadRoomQueueSnapshot(roomId: string, previousTag?: string): Promise<{
  queue: RoomQueue | null;
  tag: string | null;
}> {
  let response: Response;
  try {
    response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/queue`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: previousTag && QUEUE_TAG.test(previousTag) ? { 'If-None-Match': previousTag } : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new RoomRequestError('The room service could not be reached. Try again shortly.', 0);
  }
  if (response.status === 304 && previousTag) return { queue: null, tag: previousTag };
  if (!response.ok) {
    let message = 'The request could not be completed.';
    try {
      const body: unknown = await response.json();
      if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') message = body.message;
    } catch { /* Keep the generic error. */ }
    throw new RoomRequestError(message, response.status);
  }
  let queue: RoomQueue | null = null;
  try {
    queue = readRoomQueue(await response.json(), roomId);
  } catch { /* Invalid response is handled below. */ }
  if (!queue) throw new RoomRequestError('The queue service returned an unexpected response.', 502);
  const tag = response.headers.get('etag');
  return { queue, tag: tag && QUEUE_TAG.test(tag) ? tag : null };
}
