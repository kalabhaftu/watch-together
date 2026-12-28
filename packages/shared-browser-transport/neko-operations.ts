import type { IncomingMessage } from 'node:http';

/** Fixed Neko operations used by the authenticated gateway. */
export function isNekoOperation(method: string | undefined, path: string | undefined, upgrade = false): boolean {
  if (!path || !method) return false;
  if (upgrade) return method === 'GET' && path === '/api/ws';
  if (method === 'GET') return path === '/api/whoami';
  if (method === 'POST' && (path === '/api/login' || path === '/api/members')) return true;
  const member = /^\/api\/members\/[A-Za-z0-9_](?:[A-Za-z0-9._-]{0,62}[A-Za-z0-9_])?$/u.test(path);
  const session = /^\/api\/sessions\/[A-Za-z0-9_](?:[A-Za-z0-9._-]{0,62}[A-Za-z0-9_])?$/u.test(path);
  return (member && (method === 'POST' || method === 'DELETE')) || (session && method === 'DELETE');
}

export function nekoProxyHeaders(request: IncomingMessage, origin: URL, token?: string): Record<string, string> | null {
  const allowed = ['accept', 'accept-encoding', 'authorization', 'cookie', 'content-type', 'content-length',
    'connection', 'upgrade', 'sec-websocket-key', 'sec-websocket-version'];
  const headers: Record<string, string> = {};
  for (const name of allowed) {
    const values = request.headersDistinct[name];
    if (!values) continue;
    if (values.length !== 1 || /[\r\n\0]/u.test(values[0] ?? '')) return null;
    headers[name] = values[0]!;
  }
  if (request.headers['transfer-encoding'] !== undefined || request.headers.expect !== undefined) return null;
  headers.host = origin.host;
  headers.origin = origin.origin;
  if (token) headers['x-watch-worker-proxy'] = token;
  return headers;
}
