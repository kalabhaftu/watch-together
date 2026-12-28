import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { isIP } from 'node:net';
import { isAbsolute } from 'node:path';
import { readRemoteWorkerScope, remoteFingerprint, type RemoteWorkerScope } from './remote-worker-protocol.js';
import { readPrivateProxyToken } from '../../../packages/shared-browser-transport/private-proxy-token.js';

export type RemoteWorkerAgentConfiguration = {
  scope: RemoteWorkerScope;
  bindHost: string;
  port: number;
  ca: Buffer;
  certificate: Buffer;
  privateKey: Buffer;
  supervisorFingerprint: string;
  gatewayFingerprint?: string;
  nekoOrigin?: URL;
  nekoProxyToken?: string;
  stateFile: string;
};

function invalid(): Error {
  return new Error('Remote worker bootstrap configuration is invalid.');
}

async function readPrivateFile(path: unknown, maximum: number): Promise<Buffer> {
  if (typeof path !== 'string' || !isAbsolute(path)) throw invalid();
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o077) !== 0 ||
        stat.size < 1 || stat.size > maximum) throw invalid();
    const data = await handle.readFile();
    if (data.length !== stat.size) throw invalid();
    return data;
  } finally {
    await handle.close();
  }
}

function privateAddress(host: unknown): host is string {
  if (typeof host !== 'string') return false;
  if (isIP(host) === 6) return host === '::1' || /^(?:fc|fd)[0-9a-f]{2}:/iu.test(host);
  if (isIP(host) !== 4) return false;
  const [a, b] = host.split('.').map(Number);
  return a === 127 || a === 10 || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168);
}

// A private, operator-provided bootstrap fixes the only session this agent can manage.
export async function loadRemoteWorkerAgentConfiguration(): Promise<RemoteWorkerAgentConfiguration> {
  if (process.platform !== 'linux') throw invalid();
  const contents = await readPrivateFile(process.env.SHARED_BROWSER_REMOTE_BOOTSTRAP_FILE, 16_384);
  const raw: unknown = JSON.parse(contents.toString('utf8'));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid();
  const row = raw as Record<string, unknown>;
  const keys = ['scope', 'bindHost', 'port', 'caFile', 'certificateFile', 'privateKeyFile', 'supervisorFingerprint', 'stateFile'];
  const remoteKeys = ['gatewayFingerprint', 'nekoOrigin', 'nekoProxyTokenFile'];
  if (remoteKeys.some((key) => key in row)) keys.push(...remoteKeys);
  if (Object.keys(row).length !== keys.length || keys.some((key) => !(key in row))) throw invalid();
  const scope = readRemoteWorkerScope(row.scope);
  const fingerprint = remoteFingerprint(row.supervisorFingerprint);
  if (!scope || !fingerprint || Date.parse(scope.expiresAt) > Date.now() + 86_460_000 ||
      !privateAddress(row.bindHost) || !Number.isInteger(row.port) || Number(row.port) < 1 || Number(row.port) > 65_535 ||
      typeof row.stateFile !== 'string' || !isAbsolute(row.stateFile)) throw invalid();
  const [ca, certificate, privateKey] = await Promise.all([
    readPrivateFile(row.caFile, 65_536), readPrivateFile(row.certificateFile, 65_536),
    readPrivateFile(row.privateKeyFile, 65_536),
  ]);
  let gatewayFingerprint: string | undefined, nekoOrigin: URL | undefined, nekoProxyToken: string | undefined;
  if ('gatewayFingerprint' in row) {
    const gatewayPin = remoteFingerprint(row.gatewayFingerprint);
    if (!gatewayPin || gatewayPin === fingerprint || typeof row.nekoOrigin !== 'string' ||
        row.nekoOrigin !== 'http://127.0.0.1:3181') throw invalid();
    gatewayFingerprint = gatewayPin;
    nekoOrigin = new URL(row.nekoOrigin);
    nekoProxyToken = readPrivateProxyToken(row.nekoProxyTokenFile);
  }
  return { scope, bindHost: row.bindHost, port: Number(row.port), ca, certificate, privateKey,
    supervisorFingerprint: fingerprint, stateFile: row.stateFile, gatewayFingerprint, nekoOrigin, nekoProxyToken };
}
