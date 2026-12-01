import { roomRequest, RoomRequestError } from '../../room-request';
import { isRoomActivityCursor, readRoomActivityPage, type RoomActivityPage } from '../../room-activity-contract';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 30;

export async function loadRoomActivityPage(roomId: string, before: string | null = null): Promise<RoomActivityPage> {
  if (!UUID_PATTERN.test(roomId) || (before !== null && !isRoomActivityCursor(before))) {
    throw new RoomRequestError('This room activity page could not be identified.', 400);
  }

  const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (before !== null) query.set('before', before);
  const result = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/activity?${query.toString()}`,
    'GET',
  );
  const page = readRoomActivityPage(result, PAGE_SIZE);
  if (!page || (before !== null && page.nextCursor === before)) {
    throw new RoomRequestError('The room activity service returned an unexpected response.', 502);
  }
  return page;
}
