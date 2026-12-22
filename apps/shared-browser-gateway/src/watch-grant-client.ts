import { request as httpsRequest } from 'node:https';
import type { IncomingMessage } from 'node:http';
import type { ClientRequest } from 'node:http';
import { isIP } from 'node:net';
import {
  readSharedBrowserGrantIntrospectionBatchRequest,
  readSharedBrowserGrantIntrospectionBatchResponse,
  type SharedBrowserGrantIntrospectionBatchResponse,
} from '../../../packages/contracts/shared-browser-gateway.js';
import {
  readSharedBrowserActivityLeaseRequest,
  readSharedBrowserActivityLeaseResponse,
  type SharedBrowserActivityLeaseRequest,
} from '../../../packages/contracts/shared-browser-activity.js';

const INTROSPECTION_PATH = '/internal/shared-browser/grants/introspect-batch';
const ACTIVITY_PATH = '/internal/shared-browser/activity';
const MAX_RESPONSE_BYTES = 16 * 1024;
const MIN_TIMEOUT_MS = 100;
const MAX_TIMEOUT_MS = 30_000;
const API_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const UNAVAILABLE_MESSAGE = 'Shared browser authorization is unavailable.';

export type WatchGrantClientConfiguration = {
  apiUrl: URL;
  bearerToken: string;
  ca: Buffer;
  timeoutMs: number;
};

function unavailable(): Error {
  return new Error(UNAVAILABLE_MESSAGE);
}

function isCanonicalApiToken(value: string): boolean {
  if (!API_TOKEN_PATTERN.test(value)) return false;
  const decoded = Buffer.from(value, 'base64url');
  return decoded.byteLength === 32 && decoded.toString('base64url') === value;
}

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 ||
    parts[0] === 127 ||
    (parts[0] === 172 && parts[1]! >= 16 && parts[1]! <= 31) ||
    (parts[0] === 192 && parts[1] === 168);
}

function isPrivateHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/gu, '').replace(/\.$/u, '');
  if (normalized === 'localhost') return true;
  if (isIP(normalized) === 4) return isPrivateIpv4(normalized);
  if (isIP(normalized) === 6) {
    return normalized === '::1' || /^(?:fc|fd)[0-9a-f]{2}:/u.test(normalized);
  }
  return !normalized.includes('.') ||
    ['.internal', '.local', '.svc', '.private', '.home.arpa'].some((suffix) => normalized.endsWith(suffix));
}

function apiEndpoint(apiUrl: URL, path: string): URL {
  if (
    apiUrl.protocol !== 'https:' ||
    !apiUrl.hostname ||
    apiUrl.username ||
    apiUrl.password ||
    apiUrl.search ||
    apiUrl.hash ||
    (apiUrl.pathname !== '/' && apiUrl.pathname !== '') ||
    !isPrivateHostname(apiUrl.hostname)
  ) throw unavailable();

  return new URL(path, apiUrl.origin);
}

function isJsonContentType(value: string | undefined): boolean {
  return value?.split(';', 1)[0]?.trim().toLowerCase() === 'application/json';
}

function responseLengthWithinLimit(response: IncomingMessage): boolean {
  const rawLength = response.headers['content-length'];
  if (rawLength === undefined) return true;
  if (Array.isArray(rawLength) || !/^\d+$/u.test(rawLength)) return false;
  const length = Number(rawLength);
  return Number.isSafeInteger(length) && length <= MAX_RESPONSE_BYTES;
}

function readResponse(response: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    response.on('data', (chunk: Buffer | string) => {
      const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) {
        response.destroy();
        reject(unavailable());
        return;
      }
      chunks.push(value);
    });
    response.on('error', () => reject(unavailable()));
    response.on('end', () => resolve(Buffer.concat(chunks, bytes)));
  });
}

export class WatchGrantClient {
  private readonly endpoint: URL;
  private readonly activityEndpoint: URL;
  private readonly bearerToken: string;
  private readonly ca: Buffer;
  private readonly timeoutMs: number;

  constructor(configuration: WatchGrantClientConfiguration) {
    this.endpoint = apiEndpoint(configuration.apiUrl, INTROSPECTION_PATH);
    this.activityEndpoint = apiEndpoint(configuration.apiUrl, ACTIVITY_PATH);
    if (!isCanonicalApiToken(configuration.bearerToken)) throw unavailable();
    if (configuration.ca.byteLength === 0) throw unavailable();
    if (
      !Number.isSafeInteger(configuration.timeoutMs) ||
      configuration.timeoutMs < MIN_TIMEOUT_MS ||
      configuration.timeoutMs > MAX_TIMEOUT_MS
    ) throw unavailable();

    this.bearerToken = configuration.bearerToken;
    this.ca = Buffer.from(configuration.ca);
    this.timeoutMs = configuration.timeoutMs;
  }

  async inspectBatch(tokens: readonly string[]): Promise<SharedBrowserGrantIntrospectionBatchResponse> {
    const requestBody = readSharedBrowserGrantIntrospectionBatchRequest({ tokens: [...tokens] });
    if (!requestBody) throw unavailable();
    const body = Buffer.from(JSON.stringify(requestBody), 'utf8');
    const responseBody = await this.post(this.endpoint, body);

    let decoded: unknown;
    try {
      decoded = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(responseBody)) as unknown;
    } catch {
      throw unavailable();
    }

    const response = readSharedBrowserGrantIntrospectionBatchResponse(decoded);
    if (!response || response.grants.length !== requestBody.tokens.length) throw unavailable();
    return response;
  }

  async recordActivity(input: SharedBrowserActivityLeaseRequest): Promise<void> {
    const requestBody = readSharedBrowserActivityLeaseRequest(input);
    if (!requestBody) throw unavailable();
    const body = Buffer.from(JSON.stringify(requestBody), 'utf8');
    const responseBody = await this.post(this.activityEndpoint, body);

    let decoded: unknown;
    try {
      decoded = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(responseBody)) as unknown;
    } catch {
      throw unavailable();
    }
    if (!readSharedBrowserActivityLeaseResponse(decoded)) throw unavailable();
  }

  private post(endpoint: URL, body: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      let settled = false;
      let request: ClientRequest | undefined;
      const finish = (result: { body: Buffer } | { error: Error }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if ('error' in result) reject(result.error);
        else resolve(result.body);
      };
      const fail = () => finish({ error: unavailable() });
      const timer = setTimeout(() => {
        fail();
        request?.destroy();
      }, this.timeoutMs);

      request = httpsRequest(endpoint, {
        method: 'POST',
        ca: this.ca,
        rejectUnauthorized: true,
        minVersion: 'TLSv1.2',
        headers: {
          accept: 'application/json',
          'accept-encoding': 'identity',
          authorization: `Bearer ${this.bearerToken}`,
          'content-type': 'application/json',
          'content-length': String(body.byteLength),
        },
      }, async (response) => {
        if (
          response.statusCode !== 200 ||
          response.headers.location !== undefined ||
          !isJsonContentType(response.headers['content-type']) ||
          (response.headers['content-encoding'] !== undefined && response.headers['content-encoding'] !== 'identity') ||
          !responseLengthWithinLimit(response)
        ) {
          response.destroy();
          fail();
          return;
        }

        try {
          const responseBody = await readResponse(response);
          finish({ body: responseBody });
        } catch {
          fail();
        }
      });

      request.on('error', fail);
      request.write(body);
      request.end();
    });
  }
}
