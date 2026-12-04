import type { QueueItem } from '../../playback-contracts';
import { readQueueItemResponse } from '../../playback-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';

export async function queueRoomMediaAsset(roomId: string, assetId: string): Promise<QueueItem> {
  const result = await roomRequest(
    `/api/room-media/${encodeURIComponent(roomId)}/${encodeURIComponent(assetId)}/queue`,
    'POST',
  );
  const parsed = readQueueItemResponse(result, roomId);
  if (!parsed) throw new RoomRequestError('The room queue returned an unexpected response.', 502);
  return parsed.item;
}
