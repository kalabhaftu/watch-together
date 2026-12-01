import { readRoomLiveKitSession } from '../../../../../../packages/contracts/room-livekit';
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
