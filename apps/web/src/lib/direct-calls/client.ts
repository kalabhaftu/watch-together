import {
  isDirectCallId,
  readDirectCallList,
  readDirectCallResponse,
  readDirectCallToken,
  type DirectCallKind,
} from '../../../../../packages/contracts/direct-calls';

import { DirectCallRequestError } from '../../../../../packages/direct-calls/controller';
export { DirectCallRequestError } from '../../../../../packages/direct-calls/controller';

async function request(path: string, method: 'GET' | 'POST', body?: unknown, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch('/api/direct-calls/' + path, {
      method, credentials: 'same-origin', cache: 'no-store', signal,
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new DirectCallRequestError('The call service is unavailable.', 0);
  }
  let value: unknown;
  try { value = await response.json(); } catch {
    throw new DirectCallRequestError('The call service returned an invalid response.', 502);
  }
  if (!response.ok) {
    const message = typeof value === 'object' && value !== null && 'message' in value && typeof value.message === 'string'
      ? value.message : 'The call request could not be completed.';
    throw new DirectCallRequestError(message, response.status);
  }
  return value;
}

function id(value: string): string {
  if (!isDirectCallId(value)) throw new DirectCallRequestError('Invalid call identifier.', 400);
  return value.toLowerCase();
}

function invalidResponse(): never {
  throw new DirectCallRequestError('The call service returned an invalid response.', 502);
}

export async function listOpenDirectCalls(signal?: AbortSignal) {
  return readDirectCallList(await request('open', 'GET', undefined, signal)) ?? invalidResponse();
}

export async function currentDirectCall(conversationId: string, signal?: AbortSignal) {
  return readDirectCallResponse(await request('conversations/' + id(conversationId) + '/call', 'GET', undefined, signal))
    ?? invalidResponse();
}

export async function startDirectCall(conversationId: string, requestId: string, kind: DirectCallKind, signal?: AbortSignal) {
  const result = readDirectCallResponse(await request(
    'conversations/' + id(conversationId) + '/call', 'POST', { requestId: id(requestId), kind }, signal,
  ));
  return result?.call ?? invalidResponse();
}

export async function readDirectCallById(callId: string, signal?: AbortSignal) {
  const result = readDirectCallResponse(await request(id(callId), 'GET', undefined, signal));
  return result?.call ?? invalidResponse();
}

export async function updateDirectCall(callId: string, action: 'accept' | 'decline' | 'end', signal?: AbortSignal) {
  const result = readDirectCallResponse(await request(id(callId) + '/' + action, 'POST', undefined, signal));
  return result?.call ?? invalidResponse();
}

// Keep the returned credential in memory and pass it directly to the media adapter.
export async function directCallMediaToken(callId: string, signal?: AbortSignal) {
  return readDirectCallToken(await request(id(callId) + '/token', 'POST', undefined, signal)) ?? invalidResponse();
}
