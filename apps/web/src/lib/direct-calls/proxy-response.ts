import {
  readDirectCallList,
  readDirectCallResponse,
  readDirectCallToken,
} from '../../../../../packages/contracts/direct-calls';
import { proxyJson } from '@/app/api/proxy-http';
import type { DirectCallRoute } from './routes';

const MAX_RESPONSE_BYTES = 64 * 1024;

export async function directCallResponse(upstream: Response, route: DirectCallRoute) {
  let value: unknown;
  try {
    value = await readBoundedJson(upstream);
  } catch {
    return proxyJson({ message: 'The call service returned an invalid response.' }, 502);
  }
  if (route.kind === 'open') {
    const list = readDirectCallList(value);
    return list ? proxyJson(list) : proxyJson({ message: 'The call service returned an invalid response.' }, 502);
  }
  if (route.kind === 'token') {
    const token = readDirectCallToken(value);
    return token && token.call.id.toLowerCase() === route.callId
      ? proxyJson(token)
      : proxyJson({ message: 'The call service returned an invalid response.' }, 502);
  }
  const result = readDirectCallResponse(value);
  const call = result?.call;
  if (!result || (!call && route.kind !== 'current') ||
      (call && route.callId && call.id.toLowerCase() !== route.callId) ||
      (call && route.conversationId && call.conversationId.toLowerCase() !== route.conversationId)) {
    return proxyJson({ message: 'The call service returned an invalid response.' }, 502);
  }
  return proxyJson(result);
}

async function readBoundedJson(response: Response): Promise<unknown> {
  if (!response.body) throw new Error('Missing response body');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error('Response too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
}
