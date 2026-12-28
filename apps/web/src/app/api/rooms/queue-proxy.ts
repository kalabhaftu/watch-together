import { readLocalFileQueueReference, readQueuePlaybackInput } from '../../../../../../packages/contracts/room-playback';
import { readPlaybackRequestId } from '../../../../../../packages/contracts/room-playback-request';
import { readRoomQueueMoveDirection } from '../../../../../../packages/contracts/room-queue-move';
import { dateField, ID_PATTERN, isRecord, safeMediaUrl, stringField, titleField, type ProxyValidationResult } from './room-proxy-utils';

export type QueueItem = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  position: number;
  addedAt: string;
  addedByUserId: string;
};

export function parseQueueMutationBody(
  kind: 'queue-create' | 'queue-next' | 'queue-remove' | 'queue-move',
  value: Record<string, unknown>,
): ProxyValidationResult<Record<string, unknown>> {
  if (kind === 'queue-create') {
    const localFileReference = readLocalFileQueueReference(value.sourceUrl) ? value.sourceUrl as string : null;
    const sourceUrl = localFileReference ?? safeMediaUrl(value.sourceUrl);
    const title = typeof value.title === 'string' ? value.title.trim() : '';
    if (!sourceUrl || (title && title.length > 120)) {
      return { ok: false, message: 'Use a supported media URL and a title under 120 characters.' };
    }
    return { ok: true, value: { sourceUrl, ...(title ? { title } : {}) } };
  }

  if (kind === 'queue-next') {
    const body = readQueuePlaybackInput(value);
    const requestId = readPlaybackRequestId(value);
    return body && requestId !== null ? { ok: true, value: { ...body, ...(requestId ? { requestId } : {}) } }
      : { ok: false, message: 'Refresh the queue and choose a video.' };
  }
  const expectedRevision = value.expectedRevision;
  if (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    return { ok: false, message: 'Refresh the queue and try again.' };
  }
  if (kind === 'queue-move') {
    const direction = readRoomQueueMoveDirection(value.direction);
    if (!direction) return { ok: false, message: 'Choose up, down, first, or last.' };
    return { ok: true, value: { expectedRevision, direction } };
  }
  return { ok: true, value: { expectedRevision } };
}

export function queueItem(value: unknown, expectedRoomId: string): QueueItem | null {
  if (!isRecord(value)) return null;
  const id = stringField(value, 'id', 36);
  const roomId = stringField(value, 'roomId', 36);
  const localFileReference = readLocalFileQueueReference(value.sourceUrl) ? value.sourceUrl as string : null;
  const sourceUrl = localFileReference ?? safeMediaUrl(value.sourceUrl);
  const title = titleField(value.title);
  const position = value.position;
  const addedAt = dateField(value, 'addedAt');
  const addedByUserId = stringField(value, 'addedByUserId', 36);
  if (
    !id || !ID_PATTERN.test(id) || !roomId || roomId !== expectedRoomId || !ID_PATTERN.test(roomId) ||
    !sourceUrl || !title || typeof position !== 'number' || !Number.isSafeInteger(position) || position < 0 ||
    !addedAt || !addedByUserId || !ID_PATTERN.test(addedByUserId)
  ) {
    return null;
  }
  return { id, roomId, sourceUrl, title, position, addedAt, addedByUserId };
}

export function queueResponse(value: unknown, expectedRoomId: string) {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length > 100) return null;
  const revision = value.revision;
  const currentQueueItemId = value.currentQueueItemId;
  if (
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    (currentQueueItemId !== null && (typeof currentQueueItemId !== 'string' || !ID_PATTERN.test(currentQueueItemId)))
  ) {
    return null;
  }
  const items = value.items.map((item) => queueItem(item, expectedRoomId));
  return items.every((item): item is QueueItem => item !== null)
    ? { items, revision, currentQueueItemId }
    : null;
}

export function queueCreateResponse(value: unknown, expectedRoomId: string) {
  if (!isRecord(value)) return null;
  const item = queueItem(value.item, expectedRoomId);
  const revision = value.revision;
  if (!item || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) return null;
  return { item, revision };
}
