import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { isSharedBrowserGrantToken } from '../../../packages/contracts/shared-browser-gateway.js';
import type { SharedBrowserGatewayGrant } from '../../../packages/contracts/shared-browser-gateway.js';
import { WatchGrantClient } from './watch-grant-client.js';
import type { SharedBrowserActivityReporter } from './activity-reporter.js';
import { proxyNekoWebSocket } from './neko-websocket-proxy.js';
import { sharedBrowserWebSocketPath } from './route-paths.js';
import type { GatewayNekoIdentity, GatewaySessionRegistry } from './session-registry.js';

const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const GATEWAY_ROUTE = new RegExp(`^/shared-browser/rooms/(${UUID_PATTERN})/sessions/(${UUID_PATTERN})/api/(whoami|ws)$`, 'iu');
const MAX_COOKIE_HEADER_BYTES = 8 * 1024;

export type SharedBrowserHttpGatewayOptions = {
  publicOrigin: string;
  grants: WatchGrantClient;
  sessions: GatewaySessionRegistry;
  activity: SharedBrowserActivityReporter;
};

type GatewayRoute = { roomId: string; sessionId: string; operation: 'whoami' | 'ws' };

function parseRoute(path: string | undefined): GatewayRoute | null {
  if (!path) return null;
  const match = GATEWAY_ROUTE.exec(path);
  if (!match) return null;
  return { roomId: match[1]!.toLowerCase(), sessionId: match[2]!.toLowerCase(), operation: match[3]!.toLowerCase() as 'whoami' | 'ws' };
}

function singleHeader(request: IncomingMessage, name: string): string | null {
  const values: string[] = [];
  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    if (request.rawHeaders[index]?.toLowerCase() === name) values.push(request.rawHeaders[index + 1] ?? '');
  }
  return values.length === 1 ? values[0]! : null;
}

function watchGrantToken(request: IncomingMessage): string | null {
  const rawCookie = singleHeader(request, 'cookie');
  if (!rawCookie || Buffer.byteLength(rawCookie, 'utf8') > MAX_COOKIE_HEADER_BYTES || /[\r\n\0]/u.test(rawCookie)) {
    return null;
  }
  let token: string | null = null;
  for (const part of rawCookie.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 1 || part.slice(0, separator).trim() !== 'watch_shared_browser') continue;
    if (token !== null) return null;
    const value = part.slice(separator + 1).trim();
    if (!isSharedBrowserGrantToken(value)) return null;
    token = value;
  }
  return token;
}

function writeJson(response: ServerResponse, status: number, value: unknown): void {
  const body = Buffer.from(JSON.stringify(value), 'utf8');
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Length': String(body.byteLength),
    'Content-Type': 'application/json; charset=utf-8',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(body);
}

function replySocket(socket: Duplex, status: 400 | 403 | 404 | 503): void {
  if (socket.destroyed || !socket.writable) return;
  const reason = status === 400 ? 'Bad Request' : status === 403 ? 'Forbidden' : status === 404 ? 'Not Found' : 'Service Unavailable';
  socket.end(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n`);
}

function grantMatchesPath(
  grant: SharedBrowserGatewayGrant | null,
  route: GatewayRoute,
): grant is SharedBrowserGatewayGrant {
  return grant !== null &&
    grant.roomId === route.roomId &&
    grant.sessionId === route.sessionId &&
    Date.parse(grant.expiresAt) > Date.now();
}

async function inspectGrant(
  grants: WatchGrantClient,
  token: string,
  route: GatewayRoute,
): Promise<SharedBrowserGatewayGrant | null> {
  const result = await grants.inspectBatch([token]);
  const grant = result.grants[0] ?? null;
  return grantMatchesPath(grant, route) ? grant : null;
}

async function handleWhoami(
  request: IncomingMessage,
  response: ServerResponse,
  route: GatewayRoute,
  options: SharedBrowserHttpGatewayOptions,
): Promise<void> {
  if (request.method !== 'GET') {
    writeJson(response, 404, { message: 'Shared browser session not found.' });
    return;
  }
  const token = watchGrantToken(request);
  if (!token) {
    writeJson(response, 404, { message: 'Shared browser session not found.' });
    return;
  }

  let grant: SharedBrowserGatewayGrant | null;
  try {
    grant = await inspectGrant(options.grants, token, route);
  } catch {
    writeJson(response, 503, { message: 'Shared browser service is unavailable.' });
    return;
  }
  if (!grant) {
    await options.sessions.revokeGrant(token).catch(() => undefined);
    writeJson(response, 404, { message: 'Shared browser session not found.' });
    return;
  }

  try {
    const identity = await options.sessions.ensure(token, grant);
    if (response.destroyed) return;
    const session = await identity.admin.whoami(identity.cookie, identity.username);
    if (response.destroyed) return;
    writeJson(response, 200, session);
  } catch {
    if (!response.destroyed) writeJson(response, 503, { message: 'Shared browser service is unavailable.' });
  }
}

async function handleUpgrade(
  request: IncomingMessage,
  socket: Duplex,
  head: Buffer,
  options: SharedBrowserHttpGatewayOptions,
): Promise<void> {
  const route = parseRoute(request.url);
  if (!route || route.operation !== 'ws') {
    replySocket(socket, 404);
    return;
  }
  const publicHost = new URL(options.publicOrigin).host.toLowerCase();
  if (
    singleHeader(request, 'origin') !== options.publicOrigin ||
    singleHeader(request, 'host')?.toLowerCase() !== publicHost
  ) {
    replySocket(socket, 403);
    return;
  }
  const token = watchGrantToken(request);
  if (!token) {
    replySocket(socket, 403);
    return;
  }

  let grant: SharedBrowserGatewayGrant | null;
  try {
    grant = await inspectGrant(options.grants, token, route);
  } catch {
    replySocket(socket, 503);
    return;
  }
  if (!grant) {
    await options.sessions.revokeGrant(token).catch(() => undefined);
    replySocket(socket, 404);
    return;
  }

  let identity: GatewayNekoIdentity;
  try {
    identity = await options.sessions.ensure(token, grant);
  } catch {
    replySocket(socket, 503);
    return;
  }

  if (socket.destroyed) return;
  let finishHandshake: () => Promise<void>;
  try {
    finishHandshake = await options.activity.activateSession(grant.sessionId);
  } catch {
    replySocket(socket, 503);
    return;
  }

  try {
    if (socket.destroyed) return;
    const connection = proxyNekoWebSocket(
      request,
      socket,
      head,
      options.publicOrigin,
      sharedBrowserWebSocketPath(route.roomId, route.sessionId),
      identity.origin,
      identity.cookie,
      identity.remoteTls,
    );
    if (!connection) return;
    try {
      options.sessions.attachConnection(token, connection);
    } catch {
      connection.close(1008);
    }
  } catch {
    replySocket(socket, 503);
  } finally {
    await finishHandshake().catch(() => undefined);
  }
}

export function createSharedBrowserHttpGateway(options: SharedBrowserHttpGatewayOptions): Server {
  const server = createServer((request, response) => {
    if (request.url === '/health/live' && request.method === 'GET') {
      response.writeHead(204, { 'Cache-Control': 'no-store' });
      response.end();
      return;
    }
    const route = parseRoute(request.url);
    if (!route || route.operation !== 'whoami') {
      writeJson(response, 404, { message: 'Shared browser session not found.' });
      return;
    }
    void handleWhoami(request, response, route, options);
  });

  server.on('upgrade', (request, socket, head) => {
    // Authentication and lease checks await network I/O before the proxy attaches.
    socket.on('error', () => socket.destroy());
    void handleUpgrade(request, socket, head, options).catch(() => socket.destroy());
  });
  server.on('clientError', (_error, socket) => replySocket(socket, 400));
  return server;
}
