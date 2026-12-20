import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';

const MIN_PORT = 1;
const MAX_PORT = 65_535;
const MIN_TIMEOUT_MS = 100;
const MAX_BODY_BYTES = 4 * 1024;

export type SupervisorServerConfiguration = {
  bindHost: string;
  port: number;
  ca: Buffer;
  certificate: Buffer;
  privateKey: Buffer;
  apiCertificateFingerprint: string;
  gatewayCertificateFingerprint: string;
  stateFilePath: string;
  requestTimeoutMs: number;
  maxBodyBytes: number;
  maxSessions: number;
};

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function readRequiredFile(name: string): Buffer {
  const value = readFileSync(required(name));
  if (value.byteLength === 0) throw new Error(`${name} must reference a non-empty file.`);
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

function privateBindAddress(value: string): string {
  const hostname = value.toLowerCase();
  const normalized = hostname.replace(/^\[|\]$/gu, '').replace(/\.$/u, '');
  if (isIP(normalized) === 4) {
    const parts = normalized.split('.').map(Number);
    const privateAddress = parts[0] === 10 ||
      (parts[0] === 172 && parts[1]! >= 16 && parts[1]! <= 31) ||
      (parts[0] === 192 && parts[1] === 168) ||
      parts[0] === 127;
    if (privateAddress) return value;
  }
  if (isIP(normalized) === 6) {
    if (normalized === '::1' || /^(?:fc|fd)[0-9a-f]{2}:/u.test(normalized) || /^fe[89ab][0-9a-f]:/u.test(normalized)) {
      return value;
    }
  }
  throw new Error('SHARED_BROWSER_SUPERVISOR_BIND_HOST must be a private or loopback IP address.');
}

function certificateFingerprint(name: string): string {
  const value = required(name).replaceAll(':', '').toLowerCase();
  if (!/^[a-f0-9]{64}$/u.test(value)) throw new Error(`${name} must be a SHA-256 certificate fingerprint.`);
  return value;
}

export function loadSupervisorServerConfiguration(): SupervisorServerConfiguration {
  const bindHost = privateBindAddress(required('SHARED_BROWSER_SUPERVISOR_BIND_HOST'));
  const port = positiveInteger('SHARED_BROWSER_SUPERVISOR_PORT', 3140, MAX_PORT);
  if (port < MIN_PORT) throw new Error('SHARED_BROWSER_SUPERVISOR_PORT is invalid.');
  const requestTimeoutMs = positiveInteger('SHARED_BROWSER_SUPERVISOR_TIMEOUT_MS', 5_000, 30_000);
  if (requestTimeoutMs < MIN_TIMEOUT_MS) throw new Error('SHARED_BROWSER_SUPERVISOR_TIMEOUT_MS is invalid.');

  const stateFilePath = required('SHARED_BROWSER_SUPERVISOR_STATE_FILE');
  if (!stateFilePath.startsWith('/') && !/^[A-Za-z]:[\\/]/u.test(stateFilePath)) {
    throw new Error('SHARED_BROWSER_SUPERVISOR_STATE_FILE must be an absolute path.');
  }
  const apiCertificateFingerprint = certificateFingerprint('SHARED_BROWSER_SUPERVISOR_API_CLIENT_SHA256');
  const gatewayCertificateFingerprint = certificateFingerprint('SHARED_BROWSER_SUPERVISOR_GATEWAY_CLIENT_SHA256');
  if (apiCertificateFingerprint === gatewayCertificateFingerprint) {
    throw new Error('Supervisor API and gateway client certificate fingerprints must be different.');
  }

  return {
    bindHost,
    port,
    ca: readRequiredFile('SHARED_BROWSER_SUPERVISOR_CA_FILE'),
    certificate: readRequiredFile('SHARED_BROWSER_SUPERVISOR_SERVER_CERT_FILE'),
    privateKey: readRequiredFile('SHARED_BROWSER_SUPERVISOR_SERVER_KEY_FILE'),
    apiCertificateFingerprint,
    gatewayCertificateFingerprint,
    stateFilePath,
    requestTimeoutMs,
    maxBodyBytes: MAX_BODY_BYTES,
    maxSessions: positiveInteger('SHARED_BROWSER_MAX_WORKERS', 1, 3),
  };
}
