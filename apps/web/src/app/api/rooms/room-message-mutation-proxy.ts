import {
  readRoomMessageEditRequest,
  readRoomMessageResponse,
} from '../../../../../../packages/contracts/room-messages';
import type { ProxyValidationResult } from './room-proxy-utils';

export function parseRoomMessageEditBody(value: Record<string, unknown>): ProxyValidationResult<unknown> {
  const request = readRoomMessageEditRequest(value);
  return request
    ? { ok: true, value: request }
    : { ok: false, message: 'Message must contain 1 to 2,000 characters.' };
}
export function readRoomMessageMutationResponse(
  payload: unknown,
  roomId: string,
  messageId: string,
) {
  const response = readRoomMessageResponse(payload, roomId);
  return response?.message.id === messageId ? response : null;
}
