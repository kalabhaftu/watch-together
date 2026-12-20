import { isSharedBrowserUuid } from '../../../packages/contracts/shared-browser.js';

const NEKO_PRIVATE_ZONE = 'shared-browser.internal';
const NEKO_HTTP_PORT = 8080;

export function sharedBrowserGatewayPath(roomId: string, sessionId: string): string {
  if (!isSharedBrowserUuid(roomId) || !isSharedBrowserUuid(sessionId)) {
    throw new Error('Shared browser route identifiers are invalid.');
  }
  return `/shared-browser/rooms/${roomId.toLowerCase()}/sessions/${sessionId.toLowerCase()}`;
}

export function sharedBrowserWhoamiPath(roomId: string, sessionId: string): string {
  return `${sharedBrowserGatewayPath(roomId, sessionId)}/api/whoami`;
}

export function sharedBrowserWebSocketPath(roomId: string, sessionId: string): string {
  return `${sharedBrowserGatewayPath(roomId, sessionId)}/api/ws`;
}

export function nekoOriginForSession(sessionId: string): URL {
  if (!isSharedBrowserUuid(sessionId)) throw new Error('Shared browser session identifier is invalid.');
  return new URL(`http://neko-${sessionId.toLowerCase()}.${NEKO_PRIVATE_ZONE}:${NEKO_HTTP_PORT}`);
}
