import { isDirectCallId } from '../../../../../packages/contracts/direct-calls';

export type DirectCallRoute = {
  kind: 'open' | 'current' | 'start' | 'read' | 'accept' | 'decline' | 'end' | 'token';
  path: string;
  callId?: string;
  conversationId?: string;
};

export function directCallRoute(method: string, segments: string[]): DirectCallRoute | null {
  if (method === 'GET' && segments.length === 1 && segments[0] === 'open') {
    return { kind: 'open', path: '/direct-calls/open' };
  }
  if (segments.length === 3 && segments[0] === 'conversations' &&
      isDirectCallId(segments[1]) && segments[2] === 'call' && (method === 'GET' || method === 'POST')) {
    const conversationId = segments[1].toLowerCase();
    return {
      kind: method === 'GET' ? 'current' : 'start',
      path: '/direct-calls/conversations/' + conversationId + '/call',
      conversationId,
    };
  }
  if (!isDirectCallId(segments[0])) return null;
  const callId = segments[0].toLowerCase();
  if (method === 'GET' && segments.length === 1) return { kind: 'read', path: '/direct-calls/' + callId, callId };
  const action = segments[1];
  if (method !== 'POST' || segments.length !== 2 ||
      (action !== 'accept' && action !== 'decline' && action !== 'end' && action !== 'token')) return null;
  return { kind: action, path: '/direct-calls/' + callId + '/' + action, callId };
}
