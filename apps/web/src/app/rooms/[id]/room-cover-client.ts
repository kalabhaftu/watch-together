import { readRoomCoverSettings, type RoomCoverSettings } from '../../../../../../packages/contracts/room-cover';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

async function requestCover(roomId: string, method: 'GET' | 'PUT' | 'DELETE', image?: Blob): Promise<RoomCoverSettings> {
  if (!ID.test(roomId)) throw new Error('Invalid room.');
  const response = await fetch(`/api/rooms/${roomId}/cover${method === 'GET' ? '/settings' : ''}`, {
    method, cache: 'no-store', ...(image ? { body: image, headers: { 'content-type': 'application/octet-stream' } } : {}),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = result && typeof result === 'object' && 'message' in result && typeof result.message === 'string' ? result.message : 'The room cover request failed.';
    throw new Error(message);
  }
  const settings = readRoomCoverSettings(result);
  if (!settings) throw new Error('The room cover response was invalid.');
  return settings;
}

export const getRoomCover = (roomId: string) => requestCover(roomId, 'GET');
export const saveRoomCover = (roomId: string, image: Blob) => requestCover(roomId, 'PUT', image);
export const removeRoomCover = (roomId: string) => requestCover(roomId, 'DELETE');
