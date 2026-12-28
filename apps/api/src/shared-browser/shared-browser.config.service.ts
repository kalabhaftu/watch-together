import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { readFileSync } from 'node:fs';

export type SharedBrowserSupervisorConfiguration = {
  url: URL;
  ca: Buffer;
  cert: Buffer;
  key: Buffer;
  timeoutMs: number;
};

const UNAVAILABLE_MESSAGE = 'Shared browser is not available.';
const MAX_SESSION_TTL_SECONDS = 86_400;
const MAX_GRANT_TTL_SECONDS = 900;
const MIN_SUPERVISOR_TIMEOUT_MS = 100;
const MAX_SUPERVISOR_TIMEOUT_MS = 30_000;
const GATEWAY_API_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function isGatewayApiToken(value: string): boolean {
  if (!GATEWAY_API_TOKEN_PATTERN.test(value)) return false;
  const decoded = Buffer.from(value, 'base64url');
  return decoded.byteLength === 32 && decoded.toString('base64url') === value;
}

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException(UNAVAILABLE_MESSAGE);
}

function configuredPositiveSeconds(name: string, maximum: number): number {
  const value = process.env[name]?.trim() ?? '';
  if (!/^[1-9]\d*$/.test(value)) throw unavailable();
  const seconds = Number(value);
  if (
    !Number.isSafeInteger(seconds) ||
    seconds > maximum ||
    !Number.isFinite(new Date(Date.now() + seconds * 1_000).getTime())
  ) {
    throw unavailable();
  }
  return seconds * 1_000;
}

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 ||
    (parts[0] === 172 && parts[1]! >= 16 && parts[1]! <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    (process.env.NODE_ENV === 'development' && parts[0] === 127);
}

function isPrivateSupervisorHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/gu, '').replace(/\.$/u, '');
  if (isIP(normalized) === 4) return isPrivateIpv4(normalized);
  if (isIP(normalized) === 6) {
    return normalized === '::1' || /^(?:fc|fd)[0-9a-f]{2}:/u.test(normalized);
  }
  if (normalized === 'localhost') return process.env.NODE_ENV === 'development';
  return !normalized.includes('.') ||
    ['.internal', '.local', '.svc', '.private', '.home.arpa'].some((suffix) => normalized.endsWith(suffix));
}

function privateHttpsUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw unavailable();
  }
  if (
    url.protocol !== 'https:' ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.pathname !== '/' && url.pathname !== '') ||
    !isPrivateSupervisorHostname(url.hostname)
  ) {
    throw unavailable();
  }
  return url;
}

@Injectable()
export class SharedBrowserConfigService {
  isEnabled(): boolean {
    return (process.env.SHARED_BROWSER_ENABLED?.trim().toLowerCase() ?? '') === 'true';
  }

  assertEnabled(): void {
    if (!this.isEnabled()) throw new NotFoundException('Shared browser session not found.');
  }

  sessionLifetimeMs(): number {
    this.assertEnabled();
    return configuredPositiveSeconds('SHARED_BROWSER_SESSION_TTL_SECONDS', MAX_SESSION_TTL_SECONDS);
  }

  maximumSessionLifetimeMs(): number {
    const defaultMs = this.sessionLifetimeMs();
    const maximumMs = process.env.SHARED_BROWSER_MAX_SESSION_TTL_SECONDS?.trim()
      ? configuredPositiveSeconds('SHARED_BROWSER_MAX_SESSION_TTL_SECONDS', MAX_SESSION_TTL_SECONDS)
      : defaultMs;
    if (maximumMs < defaultMs) throw unavailable();
    return maximumMs;
  }

  grantLifetimeMs(): number {
    this.assertEnabled();
    return configuredPositiveSeconds('SHARED_BROWSER_GRANT_TTL_SECONDS', MAX_GRANT_TTL_SECONDS);
  }

  isGatewayAuthorizationValid(authorization: string | undefined): boolean {
    this.assertEnabled();
    const configuredToken = process.env.SHARED_BROWSER_GATEWAY_API_TOKEN?.trim() ?? '';
    if (!isGatewayApiToken(configuredToken)) throw unavailable();

    const match = /^Bearer ([A-Za-z0-9_-]{43})$/u.exec(authorization ?? '');
    if (!match || !isGatewayApiToken(match[1]!)) return false;
    const expected = Buffer.from(configuredToken, 'utf8');
    const supplied = Buffer.from(match[1]!, 'utf8');
    return expected.byteLength === supplied.byteLength && timingSafeEqual(expected, supplied);
  }

  supervisor(): SharedBrowserSupervisorConfiguration {
    this.assertEnabled();
    return this.supervisorForCleanup();
  }

  // Existing workers must remain stoppable when new browser sessions are disabled.
  supervisorForCleanup(): SharedBrowserSupervisorConfiguration {
    const rawUrl = process.env.SHARED_BROWSER_SUPERVISOR_URL?.trim() ?? '';
    const caPath = process.env.SHARED_BROWSER_SUPERVISOR_CA_FILE?.trim() ?? '';
    const certPath = process.env.SHARED_BROWSER_SUPERVISOR_CLIENT_CERT_FILE?.trim() ?? '';
    const keyPath = process.env.SHARED_BROWSER_SUPERVISOR_CLIENT_KEY_FILE?.trim() ?? '';
    const timeoutValue = process.env.SHARED_BROWSER_SUPERVISOR_TIMEOUT_MS?.trim() ?? '30000';
    if (!rawUrl || !caPath || !certPath || !keyPath || !/^\d+$/.test(timeoutValue)) throw unavailable();

    const timeoutMs = Number(timeoutValue);
    if (
      !Number.isSafeInteger(timeoutMs) ||
      timeoutMs < MIN_SUPERVISOR_TIMEOUT_MS ||
      timeoutMs > MAX_SUPERVISOR_TIMEOUT_MS
    ) throw unavailable();

    try {
      return {
        url: privateHttpsUrl(rawUrl),
        ca: readFileSync(caPath),
        cert: readFileSync(certPath),
        key: readFileSync(keyPath),
        timeoutMs,
      };
    } catch {
      throw unavailable();
    }
  }
}
