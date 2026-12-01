import { roomRequest, RoomRequestError } from '../../room-request';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function removeRoomMember(roomId: string, memberId: string): Promise<void> {
  if (!UUID_PATTERN.test(roomId) || !UUID_PATTERN.test(memberId)) {
    throw new RoomRequestError('This room member could not be identified.', 400);
  }

  const result = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(memberId)}`,
    'DELETE',
  );
  if (result !== null) {
    throw new RoomRequestError('The room service returned an unexpected response.', 502);
  }
}
