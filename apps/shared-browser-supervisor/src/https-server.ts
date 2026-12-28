import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import type { TLSSocket } from 'node:tls';
import {
  readSharedBrowserGatewaySessionLeaseRequest,
  readSharedBrowserGatewaySessionLeaseResponse,
} from '../../../packages/contracts/shared-browser-gateway.js';
import {
  SHARED_BROWSER_CAPACITY_CODE,
  readSharedBrowserSupervisorControllerRequest,
  readSharedBrowserSupervisorStartRequest,
} from '../../../packages/contracts/shared-browser-supervisor.js';
import { isSharedBrowserUuid } from '../../../packages/contracts/shared-browser.js';
import type { SupervisorServerConfiguration } from './server-config.js';
import { SupervisorCapacityError, SupervisorSessionError, SupervisorSessionService } from './supervisor-session-service.js';
import type { SupervisorHealth } from './supervisor-health.js';

type ClientRole = 'api' | 'gateway';

function sameFingerprint(left: string | undefined, right: string): boolean {
  if (!left) return false;
  const normalized = left.replaceAll(':', '').toLowerCase();
  const expected = Buffer.from(right, 'hex');
  const actual = Buffer.from(normalized, 'hex');
  return actual.byteLength === expected.byteLength && timingSafeEqual(actual, expected);
}

function roleFor(request: IncomingMessage, configuration: SupervisorServerConfiguration): ClientRole | null {
  const socket = request.socket as TLSSocket;
  if (!socket.authorized) return null;
  const fingerprint = socket.getPeerCertificate().fingerprint256;
  if (sameFingerprint(fingerprint, configuration.apiCertificateFingerprint)) return 'api';
  if (sameFingerprint(fingerprint, configuration.gatewayCertificateFingerprint)) return 'gateway';
  return null;
}

function sendJson(response: ServerResponse, status: number, value: unknown): void {
  const body = Buffer.from(JSON.stringify(value), 'utf8');
  response.writeHead(status, {
    'cache-control': 'no-store',
    connection: 'close',
    'content-length': String(body.byteLength),
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
  });
  response.end(body);
}

function sendEmptyJson(response: ServerResponse, status: number): void {
  sendJson(response, status, {});
}

class InvalidRequest extends Error {}

function hasUniqueTopLevelKeys(text: string): boolean {
  const keys = new Set<string>();
  const stack: Array<'{' | '['> = [];
  let inString = false;
  let escaped = false;
  let keyStart = -1;
  let expectKey = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === '\\') {
        escaped = true;
      } else if (character === '"') {
        inString = false;
        if (keyStart >= 0) {
          let key: unknown;
          try {
            key = JSON.parse(text.slice(keyStart, index + 1)) as unknown;
          } catch {
            return false;
          }
          if (typeof key !== 'string' || keys.has(key)) return false;
          keys.add(key);
          keyStart = -1;
        }
      }
      continue;
    }

    if (character === '"') {
      inString = true;
      if (stack.length === 1 && stack[0] === '{' && expectKey) keyStart = index;
    } else if (character === '{' || character === '[') {
      if (stack.length === 0 && character === '{') expectKey = true;
      else if (stack.length === 1 && stack[0] === '{') expectKey = false;
      stack.push(character);
    } else if (character === '}' || character === ']') {
      stack.pop();
    } else if (character === ':' && stack.length === 1 && stack[0] === '{') {
      expectKey = false;
    } else if (character === ',' && stack.length === 1 && stack[0] === '{') {
      expectKey = true;
    }
  }
  return !inString && stack.length === 0;
}

async function readRequestBody(request: IncomingMessage, maximumBytes: number): Promise<unknown> {
  if (request.headers['transfer-encoding'] !== undefined || request.headers.expect !== undefined) {
    request.destroy();
    throw new InvalidRequest();
  }
  const rawLength = request.headers['content-length'];
  if (!rawLength || !/^\d+$/u.test(rawLength)) throw new InvalidRequest();
  const contentLength = Number(rawLength);
  if (!Number.isSafeInteger(contentLength) || contentLength < 1 || contentLength > maximumBytes) {
    request.destroy();
    throw new InvalidRequest();
  }
  const contentType = request.headers['content-type'];
  if (!contentType || !/^application\/json(?:\s*;|$)/iu.test(contentType)) throw new InvalidRequest();

  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request) {
    const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += value.byteLength;
    if (bytes > maximumBytes) {
      request.destroy();
      throw new InvalidRequest();
    }
    chunks.push(value);
  }
  if (bytes !== contentLength) throw new InvalidRequest();
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    const parsed: unknown = JSON.parse(text);
    if (!hasUniqueTopLevelKeys(text)) throw new InvalidRequest();
    return parsed;
  } catch {
    throw new InvalidRequest();
  }
}

function routePath(request: IncomingMessage): string | null {
  const url = request.url;
  if (!url || url.includes('?') || url.includes('#') || url.includes('\\')) return null;
  return url;
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  configuration: SupervisorServerConfiguration,
  sessions: SupervisorSessionService,
  health: SupervisorHealth,
): Promise<void> {
  const role = roleFor(request, configuration);
  if (!role) {
    sendEmptyJson(response, 403);
    request.resume();
    return;
  }

  const path = routePath(request);
  if (!path) {
    sendEmptyJson(response, 404);
    request.resume();
    return;
  }

  try {
    if (role === 'api' && request.method === 'GET' && path === '/v1/health') {
      if (request.headers['content-length'] !== undefined || request.headers['transfer-encoding'] !== undefined) {
        throw new InvalidRequest();
      }
      if (await health.ready()) sendJson(response, 200, { ready: true });
      else sendEmptyJson(response, 503);
      return;
    }
    if (role === 'api' && request.method === 'GET' && path === '/v1/cloud/profiles') {
      if (request.headers['content-length'] !== undefined || request.headers['transfer-encoding'] !== undefined) {
        throw new InvalidRequest();
      }
      sendJson(response, 200, sessions.getCloudProfiles());
      return;
    }
    if (role === 'api' && request.method === 'GET' && path === '/v1/screen-presets') {
      if (request.headers['content-length'] !== undefined || request.headers['transfer-encoding'] !== undefined) {
        throw new InvalidRequest();
      }
      sendJson(response, 200, sessions.getScreenPresets());
      return;
    }
    if (role === 'api' && request.method === 'POST' && path === '/v1/sessions') {
      const input = readSharedBrowserSupervisorStartRequest(await readRequestBody(request, configuration.maxBodyBytes));
      if (!input) throw new InvalidRequest();
      const ready = await sessions.start(input);
      sendJson(response, 200, { ready });
      return;
    }

    const statusMatch = /^\/v1\/sessions\/([^/]+)\/status$/u.exec(path);
    if (role === 'api' && request.method === 'GET' && statusMatch) {
      const sessionId = statusMatch[1]!;
      if (!isSharedBrowserUuid(sessionId) || request.headers['content-length'] !== undefined ||
        request.headers['transfer-encoding'] !== undefined) throw new InvalidRequest();
      const status = await sessions.status(sessionId);
      sendJson(response, 200, status === 'starting' ? { running: false, starting: true } : { running: status === 'running' });
      return;
    }

    const controllerMatch = /^\/v1\/sessions\/([^/]+)\/controller$/u.exec(path);
    if (role === 'api' && request.method === 'PUT' && controllerMatch) {
      const rawSessionId = controllerMatch[1]!;
      if (!isSharedBrowserUuid(rawSessionId)) throw new InvalidRequest();
      const input = readSharedBrowserSupervisorControllerRequest(await readRequestBody(request, configuration.maxBodyBytes));
      if (!input) throw new InvalidRequest();
      await sessions.setController(rawSessionId, input);
      sendJson(response, 200, { updated: true });
      return;
    }

    const stopMatch = /^\/v1\/sessions\/([^/]+)$/u.exec(path);
    if (role === 'api' && request.method === 'DELETE' && stopMatch) {
      const rawSessionId = stopMatch[1]!;
      if (!isSharedBrowserUuid(rawSessionId) || request.headers['content-length'] !== undefined || request.headers['transfer-encoding'] !== undefined) {
        throw new InvalidRequest();
      }
      await sessions.stop(rawSessionId);
      sendJson(response, 200, { stopped: true });
      return;
    }

    if (role === 'gateway' && request.method === 'POST' && path === '/v1/gateway/session-lease') {
      const input = readSharedBrowserGatewaySessionLeaseRequest(await readRequestBody(request, configuration.maxBodyBytes));
      if (!input) throw new InvalidRequest();
      const lease = await sessions.getGatewayLease(input.sessionId);
      const payload = readSharedBrowserGatewaySessionLeaseResponse({ lease });
      if (!payload) throw new SupervisorSessionError(503);
      sendJson(response, 200, payload);
      return;
    }

    sendEmptyJson(response, 404);
    request.resume();
  } catch (error) {
    if (response.destroyed || response.writableEnded) return;
    if (error instanceof InvalidRequest) {
      sendEmptyJson(response, 400);
      return;
    }
    if (error instanceof SupervisorCapacityError) {
      sendJson(response, 503, { code: SHARED_BROWSER_CAPACITY_CODE });
      return;
    }
    if (error instanceof SupervisorSessionError) {
      sendEmptyJson(response, error.status);
      return;
    }
    sendEmptyJson(response, 503);
  }
}

export function createSupervisorHttpsServer(
  configuration: SupervisorServerConfiguration,
  sessions: SupervisorSessionService,
  health: SupervisorHealth,
): Server {
  const server = createServer({
    ca: configuration.ca,
    cert: configuration.certificate,
    key: configuration.privateKey,
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true,
    requestCert: true,
    maxHeaderSize: 8 * 1024,
    headersTimeout: configuration.requestTimeoutMs,
    requestTimeout: configuration.requestTimeoutMs,
    keepAliveTimeout: 1_000,
  }, (request, response) => {
    void handleRequest(request, response, configuration, sessions, health);
  });
  server.maxRequestsPerSocket = 100;
  server.on('clientError', (_error, socket) => {
    socket.destroy();
  });
  return server;
}
