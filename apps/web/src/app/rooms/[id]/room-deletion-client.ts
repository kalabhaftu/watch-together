import { readRoomDeletionRequest } from '../../../../../../packages/contracts/room-deletion';

export type RoomDeletionResult = 'deleted' | 'denied' | 'unavailable' | 'uncertain';

export async function deleteRoom(roomId: string): Promise<RoomDeletionResult> {
  const input = readRoomDeletionRequest({ confirmation: 'DELETE' });
  if (!input) return 'denied';
  try {
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/delete`, {
      method: 'DELETE', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      signal: AbortSignal.timeout(65_000),
    });
    if (response.status === 204) return 'deleted';
    if ([400, 401, 403, 413, 415, 429].includes(response.status)) return 'denied';
    if (response.status === 404) return 'unavailable';
    return 'uncertain';
  } catch { return 'uncertain'; }
}
