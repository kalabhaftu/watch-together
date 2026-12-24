import { readRoomLiveKitSession, type RoomLiveKitSession } from '../../../../../../../packages/contracts/room-livekit';
import { roomRequest, RoomRequestError } from '../../../room-request';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isLocalDevelopmentPage(): boolean {
  if (typeof window === 'undefined' || window.location.protocol !== 'http:') return false;
  const hostname = window.location.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '::1' || /^127(?:\.\d{1,3}){3}$/.test(hostname);
}

export async function requestRoomLiveKitSession(roomId: string): Promise<RoomLiveKitSession> {
  if (!UUID_PATTERN.test(roomId)) throw new RoomRequestError('Choose a valid room.', 400);
  const response = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/livekit-token`, 'POST', {});
  const session = readRoomLiveKitSession(response, {
    allowInsecureLocalhost: isLocalDevelopmentPage(),
    expectedRoomName: `watch:${roomId.toLowerCase()}`,
    skipLocalExpiryClockCheck: true,
  });
  if (!session) throw new RoomRequestError('The voice service returned invalid connection information.', 502);
  return session;
}
