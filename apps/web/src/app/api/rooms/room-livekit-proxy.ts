import {
  readRoomLiveKitSession,
  readRoomPlaybackStreamSession,
  readRoomPlaybackStreamStopRequest,
  readRoomPlaybackStreamStopResponse as readStopResponse,
  readRoomPlaybackStreamTokenRequest,
  type RoomPlaybackStreamStopRequest,
  type RoomPlaybackStreamTokenRequest,
} from '../../../../../../packages/contracts/room-livekit';
import { isRecord, type ProxyValidationResult } from './room-proxy-utils';

export function parseRoomLiveKitTokenRequest(value: unknown): ProxyValidationResult<Record<string, never>> {
  if (!isRecord(value) || Object.keys(value).length !== 0) {
    return { ok: false, message: 'Send an empty JSON object to request voice access.' };
  }
  return { ok: true, value: {} };
}

export function readRoomLiveKitTokenResponse(value: unknown, roomId: string) {
  return readRoomLiveKitSession(value, {
    allowInsecureLocalhost: process.env.NODE_ENV === 'development',
    expectedRoomName: `watch:${roomId.toLowerCase()}`,
  });
}

export function parseRoomPlaybackStreamTokenRequest(value: unknown): ProxyValidationResult<RoomPlaybackStreamTokenRequest> {
  const request = readRoomPlaybackStreamTokenRequest(value);
  return request
    ? { ok: true, value: request }
    : { ok: false, message: 'Send a valid playback stream token request.' };
}

export function readRoomPlaybackStreamTokenResponse(
  value: unknown,
  roomId: string,
  request: RoomPlaybackStreamTokenRequest,
) {
  const session = readRoomPlaybackStreamSession(value, {
    allowInsecureLocalhost: process.env.NODE_ENV === 'development',
    expectedRole: request.role,
    expectedSourceFingerprint: request.sourceFingerprint,
    ...(request.role === 'subscriber' ? { expectedStreamSessionId: request.streamSessionId } : {}),
  });
  return session && session.roomName === `watch-playback:${roomId.toLowerCase()}:${session.streamSessionId}`
    ? session
    : null;
}

export function parseRoomPlaybackStreamStopRequest(
  value: unknown,
): ProxyValidationResult<RoomPlaybackStreamStopRequest> {
  const request = readRoomPlaybackStreamStopRequest(value);
  return request
    ? { ok: true, value: request }
    : { ok: false, message: 'Send a playback source fingerprint and stream session ID.' };
}

export function readRoomPlaybackStreamStopResponse(value: unknown) {
  return readStopResponse(value);
}
