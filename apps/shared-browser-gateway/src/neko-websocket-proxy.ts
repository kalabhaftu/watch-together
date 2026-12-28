import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import type { ClientRequest } from 'node:http';
import type { Duplex } from 'node:stream';
import type { ConnectionOptions } from 'node:tls';

const WEBSOCKET_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const WEBSOCKET_PATH = '/api/ws';
const PUBLIC_WEBSOCKET_PATH_PATTERN = /^\/shared-browser\/rooms\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/sessions\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/api\/ws$/u;
const MAX_COOKIE_LENGTH = 4_096;
const HANDSHAKE_TIMEOUT_MS = 10_000;
const CLOSE_TIMEOUT_MS = 500;

export type NekoWebSocketProxyConnection = {
  readonly closed: boolean;
  close(code?: number): void;
};

function httpError(socket: Duplex, status: 400 | 403 | 404 | 502): void {
  if (socket.destroyed || !socket.writable) return;
  const reason = status === 400
    ? 'Bad Request'
    : status === 403
      ? 'Forbidden'
      : status === 404
        ? 'Not Found'
        : 'Bad Gateway';
  socket.end(
    `HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n`,
  );
}

function singleRawHeader(request: IncomingMessage, name: string): string | null {
  const wanted = name.toLowerCase();
  const values: string[] = [];
  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    if (request.rawHeaders[index]?.toLowerCase() === wanted) {
      values.push(request.rawHeaders[index + 1] ?? '');
    }
  }
  return values.length === 1 ? values[0]!.trim() : null;
}

function parseOrigin(value: string): URL | null {
  try {
    const parsed = new URL(value);
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      !parsed.hostname ||
      parsed.username || parsed.password ||
      parsed.pathname !== '/' || parsed.search || parsed.hash ||
      value !== parsed.origin
    ) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 ||
    (parts[0] === 172 && parts[1]! >= 16 && parts[1]! <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    parts[0] === 127;
}

function isPrivateNekoHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/gu, '').replace(/\.$/u, '');
  if (isIP(normalized) === 4) return isPrivateIpv4(normalized);
  if (isIP(normalized) === 6) {
    return normalized === '::1' || /^(?:fc|fd)[0-9a-f]{2}:/u.test(normalized);
  }
  return normalized === 'localhost' ||
    !normalized.includes('.') ||
    ['.internal', '.local', '.svc', '.private', '.home.arpa'].some((suffix) => normalized.endsWith(suffix));
}

function parsePrivateNekoOrigin(value: URL): URL | null {
  try {
    const parsed = new URL(value.href);
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      !parsed.hostname ||
      parsed.username || parsed.password ||
      (parsed.pathname !== '/' && parsed.pathname !== '') ||
      parsed.search || parsed.hash ||
      !isPrivateNekoHostname(parsed.hostname)
    ) return null;
    return parsed;
  } catch {
    return null;
  }
}

function validCookiePair(cookie: string): boolean {
  if (cookie.length === 0 || cookie.length > MAX_COOKIE_LENGTH || /[\u0000-\u0020\u007f]/u.test(cookie)) return false;
  const separator = cookie.indexOf('=');
  if (separator < 1 || separator === cookie.length - 1) return false;
  const name = cookie.slice(0, separator);
  const value = cookie.slice(separator + 1);
  return /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/u.test(name) && !/[;,"\\]/u.test(value);
}

function isUpgradeToken(value: string | null, expected: string): boolean {
  return value !== null && value.trim().toLowerCase() === expected;
}

function hasUpgradeConnection(value: string | null): boolean {
  return value !== null && value.split(',').some((token) => token.trim().toLowerCase() === 'upgrade');
}

function canonicalWebSocketKey(value: string | null): value is string {
  if (value === null || !/^[A-Za-z0-9+/]{22}==$/u.test(value)) return false;
  const decoded = Buffer.from(value, 'base64');
  return decoded.byteLength === 16 && decoded.toString('base64') === value;
}

function expectedAccept(key: string): string {
  return createHash('sha1').update(key + WEBSOCKET_GUID, 'ascii').digest('base64');
}

function exactAccept(actual: string | null, expected: string): boolean {
  if (actual === null) return false;
  const actualBytes = Buffer.from(actual, 'ascii');
  const expectedBytes = Buffer.from(expected, 'ascii');
  return actualBytes.byteLength === expectedBytes.byteLength && timingSafeEqual(actualBytes, expectedBytes);
}

function validCloseCode(code: number): boolean {
  return Number.isInteger(code) &&
    ((code >= 1000 && code <= 1014 && ![1004, 1005, 1006].includes(code)) || (code >= 3000 && code <= 4999));
}

function closeFrame(code: number, masked: boolean): Buffer {
  const payload = Buffer.from([(code >> 8) & 0xff, code & 0xff]);
  if (!masked) return Buffer.from([0x88, payload.byteLength, ...payload]);

  const mask = randomBytes(4);
  const frame = Buffer.allocUnsafe(2 + mask.byteLength + payload.byteLength);
  frame[0] = 0x88;
  frame[1] = 0x80 | payload.byteLength;
  mask.copy(frame, 2);
  for (let index = 0; index < payload.byteLength; index += 1) {
    frame[2 + mask.byteLength + index] = payload[index]! ^ mask[index % mask.byteLength]!;
  }
  return frame;
}

function acceptMatches(request: IncomingMessage, expectedOrigin: URL, expectedRequestPath: string): string | null {
  if (request.method !== 'GET' || request.url !== expectedRequestPath || request.httpVersion !== '1.1') return null;

  const host = singleRawHeader(request, 'host');
  const origin = singleRawHeader(request, 'origin');
  const upgrade = singleRawHeader(request, 'upgrade');
  const connection = singleRawHeader(request, 'connection');
  const key = singleRawHeader(request, 'sec-websocket-key');
  const version = singleRawHeader(request, 'sec-websocket-version');
  const protocol = singleRawHeader(request, 'sec-websocket-protocol');

  if (
    host?.toLowerCase() !== expectedOrigin.host.toLowerCase() ||
    origin !== expectedOrigin.origin ||
    !isUpgradeToken(upgrade, 'websocket') ||
    !hasUpgradeConnection(connection) ||
    !canonicalWebSocketKey(key) ||
    version !== '13' ||
    protocol !== null
  ) return null;

  return key;
}

function responseAcceptsUpgrade(response: IncomingMessage, expected: string): boolean {
  const upgrade = response.headersDistinct?.upgrade;
  const connection = response.headersDistinct?.connection;
  const accept = response.headersDistinct?.['sec-websocket-accept'];
  const extensions = response.headersDistinct?.['sec-websocket-extensions'];
  const protocol = response.headersDistinct?.['sec-websocket-protocol'];
  const location = response.headersDistinct?.location;
  return response.statusCode === 101 &&
    upgrade?.length === 1 && isUpgradeToken(upgrade[0] ?? null, 'websocket') &&
    connection?.length === 1 && hasUpgradeConnection(connection[0] ?? null) &&
    accept?.length === 1 && exactAccept(accept[0] ?? null, expected) &&
    extensions === undefined && protocol === undefined && location === undefined;
}

function headersHaveDuplicates(request: IncomingMessage): boolean {
  const counts = new Map<string, number>();
  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    const name = request.rawHeaders[index]?.toLowerCase();
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [
    'host', 'origin', 'upgrade', 'connection', 'sec-websocket-key', 'sec-websocket-version',
    'sec-websocket-protocol',
  ].some((name) => (counts.get(name) ?? 0) > 1);
}

/**
 * Proxies the single Neko WebSocket signaling path. The upstream URL and cookie are
 * server-owned inputs; no browser host, path, query, cookie, or arbitrary header is forwarded.
 */
export function proxyNekoWebSocket(
  request: IncomingMessage,
  clientSocket: Duplex,
  head: Buffer,
  expectedPublicOrigin: string,
  expectedRequestPath: string,
  fixedPrivateNekoOrigin: URL,
  nekoSessionCookie: string,
  remoteTls?: ConnectionOptions,
): NekoWebSocketProxyConnection | null {
  const publicOrigin = parseOrigin(expectedPublicOrigin);
  const nekoOrigin = parsePrivateNekoOrigin(fixedPrivateNekoOrigin);
  if (!publicOrigin || !nekoOrigin || !validCookiePair(nekoSessionCookie)) {
    httpError(clientSocket, 502);
    return null;
  }
  if (!PUBLIC_WEBSOCKET_PATH_PATTERN.test(expectedRequestPath) || request.url !== expectedRequestPath) {
    httpError(clientSocket, 404);
    return null;
  }
  if (headersHaveDuplicates(request)) {
    httpError(clientSocket, 400);
    return null;
  }
  const key = acceptMatches(request, publicOrigin, expectedRequestPath);
  if (!key) {
    httpError(clientSocket, 403);
    return null;
  }

  const accept = expectedAccept(key);
  const upstreamUrl = new URL(WEBSOCKET_PATH, nekoOrigin);
  let upstreamRequest: ClientRequest | null = null;
  let upstreamSocket: Duplex | null = null;
  let upgraded = false;
  let closed = false;
  let closing = false;
  let handshakeTimer: ReturnType<typeof setTimeout> | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  const teardown = () => {
    if (closed) return;
    closed = true;
    if (handshakeTimer !== undefined) clearTimeout(handshakeTimer);
    if (closeTimer !== undefined) clearTimeout(closeTimer);
    upstreamRequest?.destroy();
    if (!clientSocket.destroyed) clientSocket.destroy();
    if (upstreamSocket && !upstreamSocket.destroyed) upstreamSocket.destroy();
  };

  const rejectHandshake = (status: 502 | 403 = 502) => {
    if (closed) return;
    closed = true;
    if (handshakeTimer !== undefined) clearTimeout(handshakeTimer);
    if (closeTimer !== undefined) clearTimeout(closeTimer);
    upstreamRequest?.destroy();
    httpError(clientSocket, status);
    if (upstreamSocket && !upstreamSocket.destroyed) upstreamSocket.destroy();
  };

  const connection: NekoWebSocketProxyConnection = {
    get closed() {
      return closed || closing;
    },
    close(code = 1008) {
      if (closed || closing) return;
      if (!validCloseCode(code)) code = 1008;
      if (!upgraded || !upstreamSocket || clientSocket.destroyed) {
        rejectHandshake(403);
        return;
      }
      try {
        closing = true;
        clientSocket.write(closeFrame(code, false));
        upstreamSocket.write(closeFrame(code, true));
      } catch {
        teardown();
        return;
      }
      if (closeTimer !== undefined) clearTimeout(closeTimer);
      closeTimer = setTimeout(teardown, CLOSE_TIMEOUT_MS);
    },
  };

  clientSocket.on('error', teardown);
  clientSocket.on('close', teardown);
  clientSocket.on('end', teardown);

  const upstreamOptions = {
    ...remoteTls,
    method: 'GET',
    agent: false,
    headers: {
      connection: 'Upgrade',
      cookie: nekoSessionCookie,
      origin: nekoOrigin.origin,
      'sec-websocket-key': key,
      'sec-websocket-version': '13',
      upgrade: 'websocket',
    },
  };
  upstreamRequest = upstreamUrl.protocol === 'https:'
    ? httpsRequest(upstreamUrl, upstreamOptions)
    : httpRequest(upstreamUrl, upstreamOptions);

  upstreamRequest.on('upgrade', (response, socket, upstreamHead) => {
    if (handshakeTimer !== undefined) clearTimeout(handshakeTimer);
    upstreamSocket = socket;
    socket.on('error', teardown);
    socket.on('close', teardown);
    socket.on('end', teardown);
    // Revocation or a timeout can finish the handshake before this event arrives.
    // The upgraded socket is no longer owned by the HTTP request in that case.
    if (closed) {
      socket.destroy();
      return;
    }
    if (!responseAcceptsUpgrade(response, accept) || clientSocket.destroyed) {
      rejectHandshake(502);
      return;
    }

    upgraded = true;
    clientSocket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    if (upstreamHead.byteLength > 0) clientSocket.write(upstreamHead);
    if (head.byteLength > 0) socket.write(head);
    clientSocket.pipe(socket);
    socket.pipe(clientSocket);
  });

  upstreamRequest.on('response', (response) => {
    response.on('error', teardown);
    response.resume();
    rejectHandshake(502);
  });
  upstreamRequest.on('error', () => rejectHandshake(502));
  handshakeTimer = setTimeout(() => rejectHandshake(502), HANDSHAKE_TIMEOUT_MS);
  upstreamRequest.end();

  return connection;
}
