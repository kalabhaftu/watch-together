import {
  readRoomPlaybackStreamSession,
  readRoomPlaybackStreamStopResponse,
  type RoomPlaybackStreamSession,
  type RoomPlaybackStreamRole,
} from '../../../../../../packages/contracts/room-livekit';
import { isPlaybackStreamSessionId } from '../../../../../../packages/contracts/room-playback';
import { roomRequest, RoomRequestError } from '../../room-request';

export type { RoomPlaybackStreamRole as PlaybackStreamRole };
export type PlaybackStreamSession = RoomPlaybackStreamSession;

const ROOM_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FINGERPRINT_PATTERN = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLocalDevelopmentPage(): boolean {
  if (typeof window === 'undefined' || window.location.protocol !== 'http:') return false;
  const hostname = window.location.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '::1' || /^127(?:\.\d{1,3}){3}$/.test(hostname);
}

export async function requestPlaybackStreamSession(
  roomId: string,
  role: RoomPlaybackStreamRole,
  sourceFingerprint: string,
  streamSessionId?: string | null,
): Promise<PlaybackStreamSession> {
  if (!ROOM_ID_PATTERN.test(roomId) || !FINGERPRINT_PATTERN.test(sourceFingerprint)) {
    throw new RoomRequestError('The local playback source is not valid.', 400);
  }

  if (role === 'subscriber' && !streamSessionId) {
    throw new RoomRequestError('The host playback stream is not active.', 409);
  }

  const body = role === 'subscriber'
    ? { role, sourceFingerprint, streamSessionId }
    : { role, sourceFingerprint };
  const response = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/playback-stream-token`,
    'POST',
    body,
  );
  if (!isRecord(response)) throw new RoomRequestError('The playback stream service returned invalid connection information.', 502);

  const session = readRoomPlaybackStreamSession(response, {
    allowInsecureLocalhost: isLocalDevelopmentPage(),
    expectedRole: role,
    expectedSourceFingerprint: sourceFingerprint,
    skipLocalExpiryClockCheck: true,
    ...(role === 'subscriber' ? { expectedStreamSessionId: streamSessionId! } : {}),
  });
  if (!session || session.roomName !== `watch-playback:${roomId.toLowerCase()}:${session.streamSessionId}`) {
    throw new RoomRequestError('The playback stream service returned invalid connection information.', 502);
  }
  return session;
}

export async function stopPlaybackStream(roomId: string, sourceFingerprint: string, streamSessionId: string): Promise<void> {
  if (!ROOM_ID_PATTERN.test(roomId) || !FINGERPRINT_PATTERN.test(sourceFingerprint) || !isPlaybackStreamSessionId(streamSessionId)) return;
  const response = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/playback-stream/stop`,
    'POST',
    { sourceFingerprint, streamSessionId },
  );
  if (!readRoomPlaybackStreamStopResponse(response)) {
    throw new RoomRequestError('The host playback stream could not be stopped.', 502);
  }
}
