import { readActiveRoomInvites, readRoomInviteDetails, type RoomInviteListItem } from '../../room-invite-management-contract';
import { roomRequest, RoomRequestError } from '../../room-request';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function loadActiveRoomInvites(roomId: string): Promise<RoomInviteListItem[]> {
  if (!UUID_PATTERN.test(roomId)) throw new RoomRequestError('This room could not be identified.', 400);
  const path = `/api/rooms/${encodeURIComponent(roomId)}/invites`;
  let invites: RoomInviteListItem[] | null;
  try {
    invites = readRoomInviteDetails(await roomRequest(`${path}/details`, 'GET'));
  } catch (cause) {
    if (!(cause instanceof RoomRequestError) || cause.status !== 404) throw cause;
    invites = readActiveRoomInvites(await roomRequest(path, 'GET'));
  }
  if (!invites) throw new RoomRequestError('The room service returned unexpected invitation data.', 502);
  return invites;
}

export async function revokeRoomInvite(roomId: string, inviteId: string): Promise<void> {
  if (!UUID_PATTERN.test(roomId) || !UUID_PATTERN.test(inviteId)) {
    throw new RoomRequestError('This invitation could not be identified.', 400);
  }
  await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/invites/${encodeURIComponent(inviteId)}`,
    'DELETE',
  );
}
