import { request } from 'node:https';
import { checkServerIdentity, type PeerCertificate } from 'node:tls';
import { setTimeout as delay } from 'node:timers/promises';
import type { SupervisorWorkerReference, SupervisorWorkerStart } from './model.js';
import {
  readRemoteWorkerScope, readRemoteWorkerStart, REMOTE_CONTAINER_ID, REMOTE_WORKER_MAX_BODY,
  REMOTE_WORKER_TIMEOUT_MS, remoteFingerprint, sameRemoteFingerprint, type RemoteWorkerScope,
} from './remote-worker-protocol.js';

export type RemoteWorkerClientConfiguration = {
  scope: RemoteWorkerScope;
  origin: string;
  ca: Buffer;
  certificate: Buffer;
  privateKey: Buffer;
  serverFingerprint: string;
};

function unavailable(): Error { return new Error('Remote shared browser worker is unavailable.'); }

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function remoteStartInput(input: SupervisorWorkerStart): Omit<SupervisorWorkerStart, 'cloudProfileId'> {
  const { sessionId, roomId, expiresAt, screen, nekoAdminToken } = input;
  return { sessionId, roomId, expiresAt, screen, nekoAdminToken };
}

// Construct only from operator-controlled bootstrap material, never a client
// request or provider response. One instance can address exactly one session.
export class RemoteWorkerClient {
  private readonly scope: RemoteWorkerScope;
  private readonly origin: URL;
  private readonly credentials: { ca: Buffer; cert: Buffer; key: Buffer };
  private readonly fingerprint: string;

  constructor(configuration: RemoteWorkerClientConfiguration) {
    const scope = readRemoteWorkerScope(configuration.scope);
    const fingerprint = remoteFingerprint(configuration.serverFingerprint);
    let origin: URL;
    try { origin = new URL(configuration.origin); } catch { throw unavailable(); }
    if (!scope || !fingerprint || origin.protocol !== 'https:' || origin.username || origin.password ||
        origin.pathname !== '/' || origin.search || origin.hash ||
        !Buffer.isBuffer(configuration.ca) || !configuration.ca.length ||
        !Buffer.isBuffer(configuration.certificate) || !configuration.certificate.length ||
        !Buffer.isBuffer(configuration.privateKey) || !configuration.privateKey.length) throw unavailable();
    this.scope = Object.freeze(scope);
    this.origin = origin;
    this.fingerprint = fingerprint;
    this.credentials = { ca: Buffer.from(configuration.ca), cert: Buffer.from(configuration.certificate),
      key: Buffer.from(configuration.privateKey) };
  }

  /** Enrollment can finish before the VM's agent has opened its listener. */
  async waitUntilAvailable(signal: AbortSignal): Promise<void> {
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      signal.throwIfAborted();
      try {
        const result = await this.post('/v1/worker/status', { sessionId: this.scope.sessionId }, signal);
        if (record(result) && Object.keys(result).length === 2 && typeof result.running === 'boolean' &&
            (result.running ? typeof result.containerId === 'string' && REMOTE_CONTAINER_ID.test(result.containerId) : result.containerId === null)) return;
      } catch { signal.throwIfAborted(); }
      await delay(1000, undefined, { signal });
    }
    throw unavailable();
  }

  async ensureStarted(input: SupervisorWorkerStart, signal?: AbortSignal): Promise<SupervisorWorkerReference> {
    const validated = readRemoteWorkerStart(remoteStartInput(input), this.scope);
    if (!validated) throw unavailable();
    const result = await this.post('/v1/worker/start', validated, signal);
    if (!record(result) || Object.keys(result).length !== 1 || typeof result.containerId !== 'string' ||
        !REMOTE_CONTAINER_ID.test(result.containerId)) throw unavailable();
    return { containerId: result.containerId };
  }

  async isRunning(reference: SupervisorWorkerReference, session: SupervisorWorkerStart): Promise<boolean> {
    if (!readRemoteWorkerStart(remoteStartInput(session), this.scope) || !REMOTE_CONTAINER_ID.test(reference.containerId)) throw unavailable();
    const result = await this.post('/v1/worker/status', { sessionId: this.scope.sessionId });
    if (!record(result) || Object.keys(result).length !== 2 || typeof result.running !== 'boolean' ||
        (result.running ? typeof result.containerId !== 'string' || !REMOTE_CONTAINER_ID.test(result.containerId) :
          result.containerId !== null)) throw unavailable();
    return result.running && result.containerId === reference.containerId;
  }

  async stop(sessionId: string, reference?: SupervisorWorkerReference): Promise<void> {
    if (sessionId.toLowerCase() !== this.scope.sessionId ||
        (reference && !REMOTE_CONTAINER_ID.test(reference.containerId))) throw unavailable();
    const result = await this.post('/v1/worker/stop', { sessionId: this.scope.sessionId });
    if (!record(result) || Object.keys(result).length !== 1 || result.stopped !== true) throw unavailable();
  }

  private post(path: string, value: object, signal?: AbortSignal): Promise<unknown> {
    const body = Buffer.from(JSON.stringify(value));
    if (body.length > REMOTE_WORKER_MAX_BODY) return Promise.reject(unavailable());
    return new Promise((resolve, reject) => {
      const req = request(new URL(path, this.origin), {
        method: 'POST', agent: false, minVersion: 'TLSv1.3', rejectUnauthorized: true,
        ...this.credentials, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REMOTE_WORKER_TIMEOUT_MS)]) : AbortSignal.timeout(REMOTE_WORKER_TIMEOUT_MS),
        checkServerIdentity: (host: string, cert: PeerCertificate) => {
          const identityError = checkServerIdentity(host, cert);
          if (identityError) return identityError;
          return sameRemoteFingerprint(cert.fingerprint256, this.fingerprint) ? undefined : unavailable();
        },
        headers: { 'content-type': 'application/json', 'content-length': body.length, connection: 'close' },
      }, (response) => {
        if (response.statusCode !== 200 || response.headers['content-type'] !== 'application/json') {
          response.destroy(); reject(unavailable()); return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > REMOTE_WORKER_MAX_BODY) { response.destroy(); reject(unavailable()); return; }
          chunks.push(chunk);
        });
        response.once('error', () => reject(unavailable()));
        response.once('aborted', () => reject(unavailable()));
        response.once('end', () => {
          try { resolve(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))) as unknown); }
          catch { reject(unavailable()); }
        });
      });
      req.once('error', () => reject(unavailable()));
      req.end(body);
    });
  }
}
