import { invoke } from '@tauri-apps/api/core';
import { isSharedBrowserIsoTimestamp, isSharedBrowserUuid } from '../../../packages/contracts/shared-browser';
import { createNekoViewerClient } from '../../../packages/shared-browser/neko-client-port';

type Bridge = { bridgeUrl: string; expiresAt: string };

// Serialize open and close across React effect cleanup and reconnects.
let operations: Promise<unknown> = Promise.resolve();
function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = operations.then(operation, operation);
  operations = result.catch(() => undefined);
  return result;
}

export function validDesktopBridgeUrl(url: URL, roomId: string, sessionId: string): boolean {
  if (!isSharedBrowserUuid(roomId) || !isSharedBrowserUuid(sessionId) || url.protocol !== 'http:' ||
    url.hostname !== '127.0.0.1' || !url.port || Number(url.port) < 1024 || url.username || url.password || url.search || url.hash) return false;
  const match = /^\/([A-Za-z0-9_-]{32,128})\/shared-browser\/rooms\/([^/]+)\/sessions\/([^/]+)$/.exec(url.pathname);
  return Boolean(match && match[2] === roomId.toLowerCase() && match[3] === sessionId.toLowerCase());
}

export function openDesktopBrowserBridge(roomId: string, sessionId: string): Promise<Bridge> {
  return serialize(async () => {
    const value = await invoke<unknown>('desktop_open_shared_browser_viewer', { roomId, sessionId });
    if (!value || typeof value !== 'object' || !('bridgeUrl' in value) || !('expiresAt' in value) ||
      typeof value.bridgeUrl !== 'string' || !isSharedBrowserIsoTimestamp(value.expiresAt) || Date.parse(value.expiresAt) <= Date.now()) {
      throw new Error('Invalid browser bridge response.');
    }
    const url = new URL(value.bridgeUrl);
    if (!validDesktopBridgeUrl(url, roomId, sessionId)) throw new Error('Invalid browser bridge address.');
    return { bridgeUrl: url.href, expiresAt: value.expiresAt };
  });
}

export function closeDesktopBrowserBridge(roomId: string, sessionId: string) {
  return serialize(() => invoke<void>('desktop_close_shared_browser_viewer', { roomId, sessionId }));
}

export async function loadDesktopNekoClient() {
  const { NekoClient, WebRTCTransport } = await import('@m1k1o/neko');
  return createNekoViewerClient(WebRTCTransport.supported(),
    () => new WebRTCTransport({ iceTransportPolicy: 'relay' }),
    (transport) => new NekoClient({ autologin: false, autoconnect: false, autoplay: true, clipboard: false, transport }));
}
