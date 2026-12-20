import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import {
  readSharedBrowserGatewaySessionLeaseRequest,
  readSharedBrowserGatewaySessionLeaseResponse,
  type SharedBrowserGatewaySessionLease,
} from '../../../packages/contracts/shared-browser-gateway.js';

const MAX_RESPONSE_BYTES = 4 * 1024;
const MIN_TIMEOUT_MS = 100;
const MAX_TIMEOUT_MS = 30_000;

const UNAVAILABLE_MESSAGE = 'Shared browser supervisor is unavailable.';

export type SharedBrowserGatewaySupervisorLeaseConfiguration = {
  url: URL;
  ca: Buffer;
  cert: Buffer;
  key: Buffer;
  timeoutMs: number;
};

export class SharedBrowserSupervisorLeaseError extends Error {
  constructor() {
    super(UNAVAILABLE_MESSAGE);
    this.name = 'SharedBrowserSupervisorLeaseError';
  }
}

function unavailable(): SharedBrowserSupervisorLeaseError {
  return new SharedBrowserSupervisorLeaseError();
}

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 ||
    (parts[0] === 172 && parts[1]! >= 16 && parts[1]! <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    parts[0] === 127;
}

function isPrivateSupervisorHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/gu, '').replace(/\.$/u, '');
  if (isIP(normalized) === 4) return isPrivateIpv4(normalized);
  if (isIP(normalized) === 6) {
    return normalized === '::1' || /^(?:fc|fd)[0-9a-f]{2}:/u.test(normalized);
  }
  return normalized === 'localhost' ||
    !normalized.includes('.') ||
    ['.internal', '.local', '.svc', '.private', '.home.arpa'].some((suffix) => normalized.endsWith(suffix));
}

function validatedConfiguration(configuration: SharedBrowserGatewaySupervisorLeaseConfiguration) {
  let url: URL;
  try {
    url = new URL(configuration.url.href);
  } catch {
    throw unavailable();
  }

  if (
    url.protocol !== 'https:' ||
    !url.hostname ||
    url.username ||
    url.password ||
    (url.pathname !== '/' && url.pathname !== '') ||
    url.search ||
    url.hash ||
    !isPrivateSupervisorHostname(url.hostname) ||
    !Buffer.isBuffer(configuration.ca) || configuration.ca.byteLength === 0 ||
    !Buffer.isBuffer(configuration.cert) || configuration.cert.byteLength === 0 ||
    !Buffer.isBuffer(configuration.key) || configuration.key.byteLength === 0 ||
    !Number.isSafeInteger(configuration.timeoutMs) ||
    configuration.timeoutMs < MIN_TIMEOUT_MS || configuration.timeoutMs > MAX_TIMEOUT_MS
  ) {
    throw unavailable();
  }

  return {
    url,
    ca: Buffer.from(configuration.ca),
    cert: Buffer.from(configuration.cert),
    key: Buffer.from(configuration.key),
    timeoutMs: configuration.timeoutMs,
  };
}

function isJsonResponse(contentType: string | undefined): boolean {
  return contentType !== undefined && /^application\/json(?:\s*;|$)/iu.test(contentType);
}

/**
 * Requests a short-lived descriptor for one supervisor-owned session. The caller can
 * provide only a session UUID; the destination and operation are fixed by this client.
 */
export class SharedBrowserSupervisorLeaseClient {
  private readonly configuration: ReturnType<typeof validatedConfiguration>;

  constructor(configuration: SharedBrowserGatewaySupervisorLeaseConfiguration) {
    this.configuration = validatedConfiguration(configuration);
  }

  async getSessionLease(sessionId: string): Promise<SharedBrowserGatewaySessionLease> {
    const input = readSharedBrowserGatewaySessionLeaseRequest({ sessionId });
    if (!input) throw unavailable();

    const endpoint = new URL('/v1/gateway/session-lease', this.configuration.url);
    const body = Buffer.from(JSON.stringify(input), 'utf8');
    const lease = await this.post(endpoint, body);
    if (!lease || lease.sessionId !== input.sessionId) throw unavailable();
    return lease;
  }

  private post(endpoint: URL, body: Buffer): Promise<SharedBrowserGatewaySessionLease | null> {
    const { ca, cert, key, timeoutMs } = this.configuration;

    return new Promise((resolve, reject) => {
      let settled = false;
      let deadline: ReturnType<typeof setTimeout> | undefined;

      const fail = () => {
        if (settled) return;
        settled = true;
        if (deadline !== undefined) clearTimeout(deadline);
        reject(unavailable());
      };

      const request = httpsRequest(endpoint, {
        method: 'POST',
        agent: false,
        ca,
        cert,
        key,
        rejectUnauthorized: true,
        minVersion: 'TLSv1.2',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'content-length': String(body.byteLength),
        },
      }, (response) => {
        response.on('error', fail);
        response.on('aborted', fail);

        const contentLengthHeader = response.headers['content-length'];
        const contentLength = contentLengthHeader === undefined ? null : Number(contentLengthHeader);
        if (
          response.statusCode !== 200 ||
          response.headers.location !== undefined ||
          !isJsonResponse(response.headers['content-type']) ||
          (contentLengthHeader !== undefined &&
            (!/^\d+$/u.test(contentLengthHeader) || !Number.isSafeInteger(contentLength) || contentLength! > MAX_RESPONSE_BYTES))
        ) {
          response.destroy();
          fail();
          return;
        }

        const chunks: Buffer[] = [];
        let bytes = 0;
        response.on('data', (chunk: Buffer | string) => {
          const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          bytes += value.byteLength;
          if (bytes > MAX_RESPONSE_BYTES) {
            fail();
            response.destroy();
            return;
          }
          chunks.push(value);
        });
        response.on('end', () => {
          if (settled) return;
          try {
            const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
            const payload: unknown = JSON.parse(text);
            const parsed = readSharedBrowserGatewaySessionLeaseResponse(payload);
            if (!parsed?.lease) throw unavailable();
            settled = true;
            if (deadline !== undefined) clearTimeout(deadline);
            resolve(parsed.lease);
          } catch {
            fail();
          }
        });
      });

      deadline = setTimeout(() => {
        fail();
        request.destroy();
      }, timeoutMs);
      request.on('error', fail);
      request.write(body);
      request.end();
    });
  }
}
