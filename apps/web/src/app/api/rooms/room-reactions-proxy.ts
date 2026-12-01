import {
  readRoomMessageReactionResponse,
  readRoomReactionMutation,
  readRoomReactionMutationResponse,
  type RoomMessageReactionResponse,
  type RoomReactionMutation,
  type RoomReactionMutationResponse,
} from '../../../../../../packages/contracts/room-reactions';
import { ID_PATTERN, isRecord, type ProxyValidationResult } from './room-proxy-utils';

export function parseRoomReactionMessageIds(query: URLSearchParams): ProxyValidationResult<string[]> {
  if (query.size !== 1 || query.getAll('messageIds').length !== 1) {
    return { ok: false, message: 'Choose valid message reactions.' };
  }
  const raw = query.get('messageIds');
  if (!raw || raw.length > 1_849) return { ok: false, message: 'Choose valid message reactions.' };
  const ids = raw.split(',');
  if (
    ids.length < 1 || ids.length > 50 ||
    !ids.every((id) => ID_PATTERN.test(id)) ||
    new Set(ids.map((id) => id.toLowerCase())).size !== ids.length
  ) {
    return { ok: false, message: 'Choose valid message reactions.' };
  }
  return { ok: true, value: ids.map((id) => id.toLowerCase()) };
}

export function parseRoomReactionMutationBody(value: Record<string, unknown>): ProxyValidationResult<RoomReactionMutation> {
  if (Object.keys(value).length !== 2 || !Object.hasOwn(value, 'emoji') || !Object.hasOwn(value, 'active')) {
    return { ok: false, message: 'Choose a valid message reaction.' };
  }
  const mutation = readRoomReactionMutation(value);
  return mutation
    ? { ok: true, value: mutation }
    : { ok: false, message: 'Choose a valid message reaction.' };
}

export function readRoomReactionsResponse(
  payload: unknown,
  messageIds: readonly string[],
): RoomMessageReactionResponse | null {
  return readRoomMessageReactionResponse(payload, messageIds);
}

export function readRoomReactionMutationResult(
  payload: unknown,
  messageId: string,
  mutation: RoomReactionMutation,
): RoomReactionMutationResponse | null {
  if (!isRecord(payload)) return null;
  const response = readRoomReactionMutationResponse(payload);
  return response && response.messageId === messageId.toLowerCase() &&
    response.emoji === mutation.emoji && response.active === mutation.active
    ? response
    : null;
}
