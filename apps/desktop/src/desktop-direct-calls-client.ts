import { invoke } from '@tauri-apps/api/core';
import {
  isDirectCallId, readDirectCallList, readDirectCallResponse, readDirectCallToken,
  type DirectCallKind,
} from '../../../packages/contracts/direct-calls';

import { DirectCallRequestError } from '../../../packages/direct-calls/controller';
export { DirectCallRequestError } from '../../../packages/direct-calls/controller';

function id(value: string): string {
  if (!isDirectCallId(value)) throw new DirectCallRequestError('Invalid call identifier.', 400);
  return value.toLowerCase();
}

async function request(command: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
  signal?.throwIfAborted();
  try {
    const response = await invoke<unknown>(command, args);
    signal?.throwIfAborted();
    return response;
  } catch (error) {
    signal?.throwIfAborted();
    const detail = typeof error === 'object' && error !== null ? error as Record<string, unknown> : {};
    throw new DirectCallRequestError(
      typeof detail.message === 'string' ? detail.message : 'The call service is unavailable.',
      typeof detail.status === 'number' ? detail.status : 0,
    );
  }
}

function invalid(): never { throw new DirectCallRequestError('The call service returned an invalid response.', 502); }

export async function listOpenDirectCalls(signal?: AbortSignal) {
  return readDirectCallList(await request('desktop_open_direct_calls', {}, signal)) ?? invalid();
}

export async function startDirectCall(conversationId: string, requestId: string, kind: DirectCallKind, signal?: AbortSignal) {
  const result = readDirectCallResponse(await request('desktop_start_direct_call', { conversationId: id(conversationId), requestId: id(requestId), kind }, signal));
  if (!result?.call || result.call.conversationId.toLowerCase() !== id(conversationId)) return invalid();
  return result.call;
}

export async function updateDirectCall(callId: string, action: 'accept' | 'decline' | 'end', signal?: AbortSignal) {
  const result = readDirectCallResponse(await request('desktop_update_direct_call', { callId: id(callId), action }, signal));
  if (!result?.call || result.call.id.toLowerCase() !== id(callId)) return invalid();
  return result.call;
}

export async function directCallMediaToken(callId: string, signal?: AbortSignal) {
  const grant = readDirectCallToken(await request('desktop_direct_call_token', { callId: id(callId) }, signal));
  if (!grant || grant.call.id.toLowerCase() !== id(callId)) return invalid();
  return grant;
}
