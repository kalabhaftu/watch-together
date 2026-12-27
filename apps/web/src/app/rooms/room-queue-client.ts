import { readQueueItemResponse, type PlaybackSource, type QueueItem } from '../playback-contracts';
import { roomRequest, RoomRequestError } from '../room-request';
import { localFileQueueReference } from '../../../../../packages/contracts/room-playback';
import {
  readRoomQueueImportResponse, type RoomQueueImportRequest,
} from '../../../../../packages/contracts/room-queue-import';
import type { RoomQueue } from '../../../../../packages/contracts/room-playback';

export async function importRoomQueue(roomId: string, request: RoomQueueImportRequest): Promise<RoomQueue> {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue/import`, 'POST', request);
  const queue = readRoomQueueImportResponse(result, roomId, process.env.NODE_ENV === 'development');
  if (!queue) throw new RoomRequestError('The queue service returned an unexpected response.', 502);
  return queue;
}

export async function addLinkToRoomQueue(roomId: string, sourceUrl: string, title: string): Promise<QueueItem> {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue`, 'POST', {
    sourceUrl,
    title: title.slice(0, 120),
  });
  const added = readQueueItemResponse(result, roomId);
  if (!added) throw new RoomRequestError('The room queue returned an unexpected response.', 502);
  return added.item;
}

export async function addLocalFileToRoomQueue(
  roomId: string,
  source: Extract<PlaybackSource, { kind: 'local-file' }>,
  title: string,
): Promise<QueueItem> {
  const sourceUrl = localFileQueueReference(source.fingerprint);
  if (!sourceUrl) throw new RoomRequestError('Choose a valid local video file first.', 400);
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue`, 'POST', {
    sourceUrl,
    title: title.slice(0, 120),
    ...(source.fileName ? { localFileName: source.fileName } : {}),
  });
  const added = readQueueItemResponse(result, roomId);
  if (!added) throw new RoomRequestError('The room queue returned an unexpected response.', 502);
  return added.item;
}
