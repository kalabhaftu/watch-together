import { createHmac } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { isIP } from 'node:net';
import { isSharedBrowserIsoTimestamp, isSharedBrowserUuid } from '../../../packages/contracts/shared-browser.js';
import type { SupervisorWorkerStart } from './model.js';

export const NEKO_IMAGE = 'ghcr.io/m1k1o/neko/chromium:3.2.0@sha256:270face8b8111e639744fb7bcdbbf0deed227900bb89d58b2f8adfc12af8c41e';

export const WORKER_LABEL = Object.freeze({
  managed: 'com.watch.shared-browser.managed',
  kind: 'com.watch.shared-browser.kind',
  session: 'com.watch.shared-browser.session-id',
  room: 'com.watch.shared-browser.room-id',
  image: 'com.watch.shared-browser.image',
  role: 'com.watch.shared-browser.trusted-role',
  gatewayContract: 'com.watch.shared-browser.gateway-contract',
  egressPolicy: 'com.watch.shared-browser.egress-policy',
  egressUrl: 'com.watch.shared-browser.egress-url',
  turnPolicy: 'com.watch.shared-browser.turn-policy',
  policyHash: 'com.watch.shared-browser.policy-sha256',
});

export const EGRESS_POLICY_LABEL_VALUE = 'dns-pinned-proxy-only-v1';
export const TURN_POLICY_LABEL_VALUE = 'rest-auth-bounded-relay-v1';
export const GATEWAY_CONTRACT_LABEL_VALUE = 'session-network-neko-alias-v1';
export const GATEWAY_NETWORK_ALIAS = 'gateway.shared-browser.internal';
export const EGRESS_NETWORK_ALIAS = 'egress.shared-browser.internal';
export const TURN_NETWORK_ALIAS = 'turn.shared-browser.internal';
export const REQUIRED_EGRESS_PROXY_URL = 'http://egress.shared-browser.internal:3128';
export const POLICY_DIRECTORY = '/etc/chromium/policies/managed';

const COOKIE_TTL_SECONDS = 90_000;
const TURN_GRACE_SECONDS = 3_600;
const MAX_WORKERS = 3;
const DEFAULT_WORKER_CPUS = 2;
const MAX_WORKER_CPUS = 6;
const WORKER_SCREENS = ['960x540@15', '1280x720@30', '1920x1080@30'] as const;
type WorkerScreen = (typeof WORKER_SCREENS)[number];

export type NekoDockerWorkerConfiguration = Readonly<{
  socketPath: string;
  networkPrefix: string;
  gatewayContainerName: string;
  egressProxyContainerName: string;
  turnContainerName: string;
  egressProxyUrl: string;
  turnFrontendUrls: readonly string[];
  turnBackendUrls: readonly string[];
  turnStaticAuthSecret: Buffer;
  maxWorkers: number;
  workerCpus: number;
  workerScreen: WorkerScreen;
}>;

export type DockerRecord = Record<string, unknown>;

export function invalidConfiguration(): Error {
  return new Error('Shared browser worker configuration is invalid.');
}

export function workerUnavailable(): Error {
  return new Error('Shared browser worker runtime is unavailable.');
}

export function isRecord(value: unknown): value is DockerRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRequired(name: string): string {
  const value = process.env[name]?.trim() ?? '';
  if (!value) throw invalidConfiguration();
  return value;
}

function parseCapacity(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return 1;
  if (!/^[1-3]$/u.test(raw.trim())) throw invalidConfiguration();
  return Number(raw.trim());
}

function parseWorkerCpus(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_WORKER_CPUS;
  const value = raw.trim();
  if (!/^[1-6]$/u.test(value)) throw invalidConfiguration();
  return Number(value);
}

function isWorkerScreen(value: unknown): value is WorkerScreen {
  return typeof value === 'string' && WORKER_SCREENS.some((screen) => screen === value);
}

function parseWorkerScreen(raw: string | undefined): WorkerScreen {
  const value = raw?.trim() || '1280x720@30';
  if (!isWorkerScreen(value)) throw invalidConfiguration();
  return value;
}

export function safeDockerName(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/u.test(name);
}

export function isContainerId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{12,64}$/u.test(value);
}

function isPublicIpv4(address: string): boolean {
  if (isIP(address) !== 4) return false;
  const [a, b, c] = address.split('.').map(Number);
  if (a === 0 || a === 10 || a === 127 || a! >= 224) return false;
  if (a === 100 && b! >= 64 && b! <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b! >= 16 && b! <= 31) return false;
  if (a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) return false;
  if (a === 198 && (b === 18 || b === 19 || b === 51)) return false;
  if (a === 203 && b === 0) return false;
  return true;
}

function parseTurnUrl(raw: string, scope: 'public' | 'private'): string | null {
  const match = /^(turns?):((?:\d{1,3}\.){3}\d{1,3}|turn\.shared-browser\.internal):(\d{1,5})(?:\?transport=(udp|tcp))?$/iu.exec(raw);
  if (!match) return null;
  const host = match[2]!;
  const port = Number(match[3]);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65_535) return null;
  const validHost = scope === 'public'
    ? isPublicIpv4(host)
    : host === 'turn.shared-browser.internal';
  return validHost ? raw : null;
}

function parseTurnUrls(raw: string, scope: 'public' | 'private'): string[] {
  const entries = raw.split(',').map((value) => value.trim()).filter(Boolean);
  if (entries.length < 1 || entries.length > 4 || new Set(entries).size !== entries.length) {
    throw invalidConfiguration();
  }
  if (entries.some((entry) => parseTurnUrl(entry, scope) === null)) throw invalidConfiguration();
  return entries;
}

function readTurnSecret(path: string): Buffer {
  if (!isAbsolute(path)) throw invalidConfiguration();
  try {
    const details = lstatSync(path);
    if (!details.isFile() || details.isSymbolicLink() || details.size < 32 || details.size > 512) {
      throw invalidConfiguration();
    }
    if ((details.mode & 0o077) !== 0) throw invalidConfiguration();
    const secret = readFileSync(path);
    if (secret.length < 32 || secret.length > 512 || secret.includes(10) || secret.includes(13)) {
      throw invalidConfiguration();
    }
    return Buffer.from(secret);
  } catch {
    throw invalidConfiguration();
  }
}

export function loadNekoDockerWorkerConfiguration(): NekoDockerWorkerConfiguration {
  if (process.platform !== 'linux') throw invalidConfiguration();
  const socketPath = readRequired('SHARED_BROWSER_DOCKER_SOCKET_PATH');
  const networkPrefix = readRequired('SHARED_BROWSER_WORKER_NETWORK_PREFIX');
  const gatewayContainerName = readRequired('SHARED_BROWSER_GATEWAY_CONTAINER_NAME');
  const egressProxyContainerName = readRequired('SHARED_BROWSER_EGRESS_PROXY_CONTAINER_NAME');
  const turnContainerName = readRequired('SHARED_BROWSER_TURN_CONTAINER_NAME');
  const egressProxyUrl = readRequired('SHARED_BROWSER_EGRESS_PROXY_URL');
  const secretPath = readRequired('SHARED_BROWSER_TURN_STATIC_AUTH_SECRET_FILE');
  if (
    !isAbsolute(socketPath) || Buffer.byteLength(socketPath, 'utf8') > 103 ||
    !/^[a-z][a-z0-9-]{0,24}$/u.test(networkPrefix) ||
    [gatewayContainerName, egressProxyContainerName, turnContainerName].some((name) => !safeDockerName(name)) ||
    new Set([gatewayContainerName, egressProxyContainerName, turnContainerName]).size !== 3 ||
    egressProxyUrl !== REQUIRED_EGRESS_PROXY_URL
  ) throw invalidConfiguration();

  const configuration: NekoDockerWorkerConfiguration = Object.freeze({
    socketPath,
    networkPrefix,
    gatewayContainerName,
    egressProxyContainerName,
    turnContainerName,
    egressProxyUrl,
    turnFrontendUrls: Object.freeze(parseTurnUrls(readRequired('SHARED_BROWSER_TURN_FRONTEND_URLS'), 'public')),
    turnBackendUrls: Object.freeze(parseTurnUrls(readRequired('SHARED_BROWSER_TURN_BACKEND_URLS'), 'private')),
    turnStaticAuthSecret: readTurnSecret(secretPath),
    maxWorkers: parseCapacity(process.env.SHARED_BROWSER_MAX_WORKERS),
    workerCpus: parseWorkerCpus(process.env.SHARED_BROWSER_WORKER_CPUS),
    workerScreen: parseWorkerScreen(process.env.SHARED_BROWSER_WORKER_SCREEN),
  });
  validateNekoDockerWorkerConfiguration(configuration);
  return configuration;
}

export function validateNekoDockerWorkerConfiguration(configuration: NekoDockerWorkerConfiguration): void {
  if (
    !configuration || typeof configuration !== 'object' || process.platform !== 'linux' ||
    typeof configuration.socketPath !== 'string' || !isAbsolute(configuration.socketPath) ||
    Buffer.byteLength(configuration.socketPath, 'utf8') > 103 ||
    !/^[a-z][a-z0-9-]{0,24}$/u.test(configuration.networkPrefix) ||
    [configuration.gatewayContainerName, configuration.egressProxyContainerName, configuration.turnContainerName]
      .some((name) => !safeDockerName(name)) ||
    new Set([configuration.gatewayContainerName, configuration.egressProxyContainerName, configuration.turnContainerName]).size !== 3 ||
    configuration.egressProxyUrl !== REQUIRED_EGRESS_PROXY_URL ||
    !Buffer.isBuffer(configuration.turnStaticAuthSecret) || configuration.turnStaticAuthSecret.length < 32 ||
    configuration.turnStaticAuthSecret.length > 512 || configuration.turnStaticAuthSecret.includes(10) ||
    configuration.turnStaticAuthSecret.includes(13) ||
    !Number.isInteger(configuration.maxWorkers) || configuration.maxWorkers < 1 || configuration.maxWorkers > MAX_WORKERS ||
    !Number.isInteger(configuration.workerCpus) || configuration.workerCpus < 1 || configuration.workerCpus > MAX_WORKER_CPUS ||
    !isWorkerScreen(configuration.workerScreen) ||
    !Array.isArray(configuration.turnFrontendUrls) || !Array.isArray(configuration.turnBackendUrls) ||
    configuration.turnFrontendUrls.length < 1 || configuration.turnFrontendUrls.length > 4 ||
    configuration.turnBackendUrls.length < 1 || configuration.turnBackendUrls.length > 4 ||
    new Set(configuration.turnFrontendUrls).size !== configuration.turnFrontendUrls.length ||
    new Set(configuration.turnBackendUrls).size !== configuration.turnBackendUrls.length ||
    configuration.turnFrontendUrls.some((url) => parseTurnUrl(url, 'public') === null) ||
    configuration.turnBackendUrls.some((url) => parseTurnUrl(url, 'private') === null)
  ) throw invalidConfiguration();
}

export function workerName(sessionId: string): string {
  return `watch-shared-browser-${sessionId.replaceAll('-', '').toLowerCase()}`;
}

export function sessionNetworkName(configuration: NekoDockerWorkerConfiguration, sessionId: string): string {
  return `${configuration.networkPrefix}-${sessionId.replaceAll('-', '').toLowerCase()}`;
}

export function policyVolumeName(sessionId: string): string {
  return `watch-shared-browser-policy-${sessionId.replaceAll('-', '').toLowerCase()}`;
}

export function policySeederName(sessionId: string): string {
  return `watch-shared-browser-policy-seeder-${sessionId.replaceAll('-', '').toLowerCase()}`;
}

export function isCanonicalAdminToken(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/u.test(value)) return false;
  const decoded = Buffer.from(value, 'base64url');
  return decoded.length === 32 && decoded.toString('base64url') === value;
}

export function workerEnvironment(configuration: NekoDockerWorkerConfiguration, input: SupervisorWorkerStart): string[] {
  if (
    !isSharedBrowserUuid(input.sessionId) || !isSharedBrowserUuid(input.roomId) ||
    !isSharedBrowserIsoTimestamp(input.expiresAt) || !isCanonicalAdminToken(input.nekoAdminToken)
  ) throw invalidConfiguration();
  const expiry = Date.parse(input.expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.now() || expiry > Date.now() + 86_460_000) {
    throw invalidConfiguration();
  }
  const turnUsername = `${Math.ceil(expiry / 1_000) + TURN_GRACE_SECONDS}:${input.sessionId.toLowerCase()}`;
  const turnCredential = createHmac('sha1', configuration.turnStaticAuthSecret)
    .update(turnUsername, 'utf8').digest('base64');
  const makeIce = (urls: readonly string[]) => JSON.stringify([{
    urls: [...urls], username: turnUsername, credential: turnCredential,
  }]);
  return [
    `NEKO_SESSION_API_TOKEN=${input.nekoAdminToken}`,
    'NEKO_MEMBER_PROVIDER=object',
    'NEKO_MEMBER_OBJECT_USERS=[]',
    'NEKO_SERVER_BIND=0.0.0.0:8080',
    'NEKO_SERVER_PROXY=false',
    'NEKO_SERVER_PATH_PREFIX=/',
    'NEKO_SESSION_COOKIE_ENABLED=true',
    'NEKO_SESSION_COOKIE_SECURE=true',
    'NEKO_SESSION_COOKIE_HTTP_ONLY=true',
    `NEKO_SESSION_COOKIE_EXPIRATION=${COOKIE_TTL_SECONDS}s`,
    `NEKO_DESKTOP_SCREEN=${configuration.workerScreen}`,
    'NEKO_WEBRTC_ICELITE=false',
    `NEKO_WEBRTC_ICESERVERS_FRONTEND=${makeIce(configuration.turnFrontendUrls)}`,
    `NEKO_WEBRTC_ICESERVERS_BACKEND=${makeIce(configuration.turnBackendUrls)}`,
  ];
}
