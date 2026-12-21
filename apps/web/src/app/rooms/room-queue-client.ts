import { readQueueItemResponse, type QueueItem } from '../playback-contracts';
import { roomRequest, RoomRequestError } from '../room-request';

export async function addLinkToRoomQueue(roomId: string, sourceUrl: string, title: string): Promise<QueueItem> {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue`, 'POST', {
    sourceUrl,
    title: title.slice(0, 120),
  });
  const added = readQueueItemResponse(result, roomId);
  if (!added) throw new RoomRequestError('The room queue returned an unexpected response.', 502);
  return added.item;
}
