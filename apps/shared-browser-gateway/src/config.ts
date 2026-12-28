import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { loadRemoteNekoCredentials } from './remote-neko-credentials.js';
import type { RemoteNekoCredentials } from './remote-neko-transport.js';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/u;
const MIN_TIMEOUT_MS = 100;
const MAX_TIMEOUT_MS = 30_000;

export type SharedBrowserGatewayConfiguration = {
  bindHost: string;
  port: number;
  publicOrigin: string;
  maxConnections: number;
  api: { url: URL; token: string; ca: Buffer; timeoutMs: number };
  supervisor: { url: URL; ca: Buffer; cert: Buffer; key: Buffer; timeoutMs: number };
  identitySecret: Buffer;
  remote?: RemoteNekoCredentials;
};

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function positiveInteger(name: string, fallback: number, maximum: number): number {
  const raw = process.env[name]?.trim() ?? String(fallback);
  if (!/^\d+$/u.test(raw)) throw new Error(`${name} must be a positive integer.`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new Error(`${name} is outside the supported range.`);
  }
  return value;
}

function timeout(name: string): number {
  const value = positiveInteger(name, 5_000, MAX_TIMEOUT_MS);
  if (value < MIN_TIMEOUT_MS) throw new Error(`${name} is outside the supported range.`);
  return value;
}

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 ||
    (parts[0] === 172 && parts[1]! >= 16 && parts[1]! <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    parts[0] === 127;
}

function isPrivateHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/gu, '').replace(/\.$/u, '');
  if (isIP(normalized) === 4) return isPrivateIpv4(normalized);
  if (isIP(normalized) === 6) {
    return normalized === '::1' || /^(?:fc|fd)[0-9a-f]{2}:/u.test(normalized);
  }
  if (normalized === 'localhost') return true;
  return !normalized.includes('.') ||
    ['.internal', '.local', '.svc', '.private', '.home.arpa'].some((suffix) => normalized.endsWith(suffix));
}

function privateHttpsOrigin(name: string): URL {
  let value: URL;
  try {
    value = new URL(required(name));
  } catch {
    throw new Error(`${name} must be a private HTTPS origin.`);
  }
  if (
    value.protocol !== 'https:' ||
    !value.hostname ||
    value.username ||
    value.password ||
    (value.pathname !== '/' && value.pathname !== '') ||
    value.search ||
    value.hash ||
    !isPrivateHostname(value.hostname)
  ) throw new Error(`${name} must be a private HTTPS origin.`);
  return value;
}

function readRequiredFile(name: string): Buffer {
  try {
    const value = readFileSync(required(name));
    if (value.byteLength === 0) throw new Error();
    return value;
  } catch {
    throw new Error(`${name} must point to a readable, non-empty file.`);
  }
}

function readIdentitySecret(): Buffer {
  const encoded = readRequiredFile('SHARED_BROWSER_GATEWAY_IDENTITY_SECRET_FILE').toString('utf8').trim();
  if (!TOKEN_PATTERN.test(encoded)) throw new Error('Gateway identity secret must encode exactly 32 bytes as canonical base64url.');
  const value = Buffer.from(encoded, 'base64url');
  if (value.byteLength !== 32 || value.toString('base64url') !== encoded) {
    throw new Error('Gateway identity secret must encode exactly 32 bytes as canonical base64url.');
  }
  return value;
}

function validatePublicOrigin(): string {
  let value: URL;
  try {
    value = new URL(required('SHARED_BROWSER_GATEWAY_PUBLIC_ORIGIN'));
  } catch {
    throw new Error('SHARED_BROWSER_GATEWAY_PUBLIC_ORIGIN must be an HTTPS origin.');
  }
  const devLocal = process.env.NODE_ENV !== 'production' &&
    value.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(value.hostname.toLowerCase());
  if (
    (!devLocal && value.protocol !== 'https:') ||
    !value.hostname ||
    value.username ||
    value.password ||
    (value.pathname !== '/' && value.pathname !== '') ||
    value.search ||
    value.hash
  ) throw new Error('SHARED_BROWSER_GATEWAY_PUBLIC_ORIGIN must be an HTTPS origin.');
  return value.origin;
}

export function loadGatewayConfiguration(): SharedBrowserGatewayConfiguration {
  const apiToken = required('SHARED_BROWSER_GATEWAY_API_TOKEN');
  if (!TOKEN_PATTERN.test(apiToken) || Buffer.from(apiToken, 'base64url').toString('base64url') !== apiToken) {
    throw new Error('SHARED_BROWSER_GATEWAY_API_TOKEN must encode exactly 32 bytes as canonical base64url.');
  }

  const bindMode = process.env.SHARED_BROWSER_GATEWAY_BIND_MODE?.trim() || 'host';
  if (bindMode !== 'host' && bindMode !== 'container') {
    throw new Error('SHARED_BROWSER_GATEWAY_BIND_MODE must be host or container.');
  }
  const bindHost = process.env.SHARED_BROWSER_GATEWAY_BIND_HOST?.trim() ||
    (bindMode === 'container' ? '0.0.0.0' : '127.0.0.1');
  if (
    bindHost.includes('/') || bindHost.includes('://') || bindHost.includes('@') ||
    bindHost.includes('\r') || bindHost.includes('\n')
  ) throw new Error('SHARED_BROWSER_GATEWAY_BIND_HOST is invalid.');
  if (
    process.env.NODE_ENV === 'production' &&
    (bindMode === 'container'
      ? bindHost !== '0.0.0.0'
      : !['127.0.0.1', '::1', 'localhost'].includes(bindHost.toLowerCase()))
  ) throw new Error('The shared browser gateway must bind to loopback in production.');
  if (bindMode === 'host' && bindHost === '0.0.0.0') {
    throw new Error('A wildcard gateway bind requires container bind mode.');
  }

  return {
    bindHost,
    port: positiveInteger('SHARED_BROWSER_GATEWAY_PORT', 3102, 65_535),
    publicOrigin: validatePublicOrigin(),
    maxConnections: positiveInteger('SHARED_BROWSER_GATEWAY_MAX_CONNECTIONS', 50, 500),
    api: {
      url: privateHttpsOrigin('SHARED_BROWSER_GATEWAY_API_URL'),
      token: apiToken,
      ca: readRequiredFile('SHARED_BROWSER_GATEWAY_API_CA_FILE'),
      timeoutMs: timeout('SHARED_BROWSER_GATEWAY_API_TIMEOUT_MS'),
    },
    supervisor: {
      url: privateHttpsOrigin('SHARED_BROWSER_GATEWAY_SUPERVISOR_URL'),
      ca: readRequiredFile('SHARED_BROWSER_GATEWAY_SUPERVISOR_CA_FILE'),
      cert: readRequiredFile('SHARED_BROWSER_GATEWAY_SUPERVISOR_CLIENT_CERT_FILE'),
      key: readRequiredFile('SHARED_BROWSER_GATEWAY_SUPERVISOR_CLIENT_KEY_FILE'),
      timeoutMs: timeout('SHARED_BROWSER_GATEWAY_SUPERVISOR_TIMEOUT_MS'),
    },
    identitySecret: readIdentitySecret(),
    remote: loadRemoteNekoCredentials(),
  };
}
